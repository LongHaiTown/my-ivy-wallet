import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  computeBalancesReport,
  computeBudgetsProgress,
  computeMonthlySummary,
  computeSpendingBreakdown,
} from "../domain/balances.js";
import { detectDuplicateTransactions } from "../domain/duplicates.js";
import { normalizeText, resolveEntity } from "../domain/resolvers.js";
import {
  getConfiguredTimezone,
  getMonthKeyInTimezone,
  toLocalDateString,
  toLocalDateTimeString,
} from "../domain/timezone.js";
import { getAuthedContext, loadWalletSnapshot } from "../supabase.js";

function jsonResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function registerReadTools(server: McpServer): void {
  // 1. list_accounts
  server.tool(
    "list_accounts",
    "List all active wallet accounts with their canonical cashflow balances (excluding soft-deleted and planned/due_date transactions), separated into available vs excluded savings balances.",
    {},
    async () => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const report = computeBalancesReport(snap.accounts, snap.transactions);
      const timeZone = getConfiguredTimezone();

      return jsonResult({
        time_zone: timeZone,
        active_transaction_count: snap.transactions.filter(
          (t) => t.date_time !== null
        ).length,
        ...report,
      });
    }
  );

  // 2. get_transactions
  server.tool(
    "get_transactions",
    "Query active transactions with human-readable account/category/tag names and local dates (Asia/Ho_Chi_Minh). Filtering by account automatically includes 2-way TRANSFERs (both outgoing account_id and incoming to_account_id).",
    {
      account: z
        .string()
        .optional()
        .describe("Account UUID or name (case/accent-insensitive)"),
      from_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
        .optional()
        .describe("Start date inclusive (YYYY-MM-DD in configured timezone)"),
      to_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
        .optional()
        .describe("End date inclusive (YYYY-MM-DD in configured timezone)"),
      type: z
        .enum(["INCOME", "EXPENSE", "TRANSFER"])
        .optional()
        .describe("Filter by transaction type"),
      category: z
        .string()
        .optional()
        .describe("Category UUID or name (case/accent-insensitive)"),
      tag: z
        .string()
        .optional()
        .describe("Tag UUID or name (e.g. 'nec' or '#nec')"),
      search: z
        .string()
        .optional()
        .describe("Substring search on title or description (accent-insensitive)"),
      include_planned: z
        .boolean()
        .optional()
        .default(false)
        .describe("Include planned transactions where date_time is null"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(500)
        .optional()
        .default(50)
        .describe("Maximum number of transactions to return (default 50, max 500)"),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();

      const accountFilter = args.account
        ? resolveEntity(args.account, snap.accounts, "Account")
        : null;
      const categoryFilter = args.category
        ? resolveEntity(args.category, snap.categories, "Category")
        : null;
      const tagFilter = args.tag
        ? resolveEntity(args.tag, snap.tags, "Tag", { stripLeadingHash: true })
        : null;

      const accMap = new Map(snap.accounts.map((a) => [a.id, a.name]));
      const catMap = new Map(snap.categories.map((c) => [c.id, c.name]));
      const tagMap = new Map(snap.tags.map((t) => [t.id, t.name]));

      const txTags = new Map<string, string[]>();
      const txTagIds = new Map<string, Set<string>>();
      for (const assoc of snap.tagAssociations) {
        const name = tagMap.get(assoc.tag_id);
        if (!name) continue;
        const names = txTags.get(assoc.associated_id) ?? [];
        names.push(name);
        txTags.set(assoc.associated_id, names);

        const ids = txTagIds.get(assoc.associated_id) ?? new Set<string>();
        ids.add(assoc.tag_id);
        txTagIds.set(assoc.associated_id, ids);
      }

      const normSearch = args.search ? normalizeText(args.search) : null;

      const matched = snap.transactions
        .filter((tx) => {
          if (!args.include_planned && !tx.date_time) return false;
          if (args.type && tx.type !== args.type) return false;

          if (accountFilter) {
            const matchesAccount =
              tx.account_id === accountFilter.id ||
              tx.to_account_id === accountFilter.id;
            if (!matchesAccount) return false;
          }

          if (categoryFilter && tx.category_id !== categoryFilter.id) {
            return false;
          }

          if (tagFilter) {
            const ids = txTagIds.get(tx.id);
            if (!ids || !ids.has(tagFilter.id)) return false;
          }

          const refDateIso = tx.date_time ?? tx.due_date;
          if (refDateIso && (args.from_date || args.to_date)) {
            const localDate = toLocalDateString(refDateIso, timeZone);
            if (args.from_date && localDate < args.from_date) return false;
            if (args.to_date && localDate > args.to_date) return false;
          }

          if (normSearch) {
            const hay = normalizeText(
              `${tx.title ?? ""} ${tx.description ?? ""}`
            );
            if (!hay.includes(normSearch)) return false;
          }

          return true;
        })
        .sort((a, b) => {
          const da = a.date_time ?? a.due_date ?? "";
          const db = b.date_time ?? b.due_date ?? "";
          return db.localeCompare(da);
        });

      const sliced = matched.slice(0, args.limit).map((tx) => {
        const refIso = tx.date_time ?? tx.due_date;
        return {
          id: tx.id,
          type: tx.type,
          amount: Number(tx.amount),
          to_amount: tx.to_amount !== null ? Number(tx.to_amount) : null,
          account_id: tx.account_id,
          account_name: accMap.get(tx.account_id) ?? null,
          to_account_id: tx.to_account_id,
          to_account_name: tx.to_account_id
            ? accMap.get(tx.to_account_id) ?? null
            : null,
          category_id: tx.category_id,
          category_name: tx.category_id
            ? catMap.get(tx.category_id) ?? null
            : null,
          tags: txTags.get(tx.id) ?? [],
          title: tx.title,
          description: tx.description,
          date_time: tx.date_time,
          due_date: tx.due_date,
          local_date: refIso ? toLocalDateString(refIso, timeZone) : null,
          local_date_time: refIso
            ? toLocalDateTimeString(refIso, timeZone)
            : null,
        };
      });

      return jsonResult({
        time_zone: timeZone,
        total_matched: matched.length,
        returned: sliced.length,
        transactions: sliced,
      });
    }
  );

  // 3. get_monthly_summary
  server.tool(
    "get_monthly_summary",
    "Compute total income, expense, net cashflow, and savings rate for a given YYYY-MM month in the configured timezone.",
    {
      month: z
        .string()
        .regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM")
        .optional()
        .describe("Month key YYYY-MM (defaults to current month)"),
      start_day_of_month: z
        .number()
        .int()
        .min(1)
        .max(28)
        .optional()
        .default(1)
        .describe("Financial period start day (1..28, default 1)"),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();
      const targetMonth = args.month ?? getMonthKeyInTimezone(new Date(), timeZone);

      const summary = computeMonthlySummary(snap.transactions, targetMonth, {
        startDayOfMonth: args.start_day_of_month,
        timeZone,
      });

      return jsonResult(summary);
    }
  );

  // 4. get_spending_breakdown
  server.tool(
    "get_spending_breakdown",
    "Break down monthly expenses by traditional category or by JARS tag (#nec, #ltss, #edu, #play, #ffa, #give).",
    {
      month: z
        .string()
        .regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM")
        .optional()
        .describe("Month key YYYY-MM (defaults to current month)"),
      group_by: z
        .enum(["category", "jar_tag"])
        .optional()
        .default("category")
        .describe("Grouping dimension: 'category' or 'jar_tag'"),
      start_day_of_month: z
        .number()
        .int()
        .min(1)
        .max(28)
        .optional()
        .default(1),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();
      const targetMonth = args.month ?? getMonthKeyInTimezone(new Date(), timeZone);

      const breakdown = computeSpendingBreakdown(
        snap.transactions,
        snap.categories,
        snap.tags,
        snap.tagAssociations,
        targetMonth,
        args.group_by,
        {
          startDayOfMonth: args.start_day_of_month,
          timeZone,
        }
      );

      return jsonResult({
        month: targetMonth,
        group_by: args.group_by,
        time_zone: timeZone,
        ...breakdown,
      });
    }
  );

  // 5. get_budget_progress
  server.tool(
    "get_budget_progress",
    "Calculate spending progress against all active budgets for a given month.",
    {
      month: z
        .string()
        .regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM")
        .optional()
        .describe("Month key YYYY-MM (defaults to current month)"),
      start_day_of_month: z
        .number()
        .int()
        .min(1)
        .max(28)
        .optional()
        .default(1),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();
      const targetMonth = args.month ?? getMonthKeyInTimezone(new Date(), timeZone);

      const budgets = computeBudgetsProgress(
        snap.budgets,
        snap.transactions,
        targetMonth,
        {
          startDayOfMonth: args.start_day_of_month,
          timeZone,
        }
      );

      return jsonResult({
        month: targetMonth,
        time_zone: timeZone,
        budgets,
      });
    }
  );

  // 6. detect_duplicates
  server.tool(
    "detect_duplicates",
    "Scan active transactions for potential duplicate entries on the same account and type within a configurable day window and relative amount tolerance.",
    {
      account: z
        .string()
        .optional()
        .describe("Optional account UUID or name to narrow the scan"),
      from_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
        .optional(),
      to_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
        .optional(),
      window_days: z
        .number()
        .int()
        .min(0)
        .max(30)
        .optional()
        .default(5)
        .describe("Maximum days apart between suspected duplicates (default 5)"),
      amount_tolerance: z
        .number()
        .min(0)
        .max(0.5)
        .optional()
        .default(0.05)
        .describe("Relative amount difference tolerance, e.g. 0.05 = 5% (default 0.05)"),
      min_score: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .default(0.55)
        .describe("Minimum similarity score 0..1 (default 0.55)"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(200)
        .optional()
        .default(30)
        .describe("Maximum number of suspected pairs to return (default 30)"),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();

      const accountFilter = args.account
        ? resolveEntity(args.account, snap.accounts, "Account")
        : null;

      const accMap = new Map(snap.accounts.map((a) => [a.id, a.name]));
      const catMap = new Map(snap.categories.map((c) => [c.id, c.name]));

      const pairs = detectDuplicateTransactions(snap.transactions, {
        accountId: accountFilter?.id,
        fromDate: args.from_date,
        toDate: args.to_date,
        windowDays: args.window_days,
        amountTolerance: args.amount_tolerance,
        minScore: args.min_score,
        limit: args.limit,
        timeZone,
      });

      return jsonResult({
        time_zone: timeZone,
        window_days: args.window_days,
        amount_tolerance: args.amount_tolerance,
        suspected_pairs_count: pairs.length,
        pairs: pairs.map((p) => ({
          ...p,
          account_name: accMap.get(p.first.account_id) ?? null,
          first_category_name: p.first.category_id
            ? catMap.get(p.first.category_id) ?? null
            : null,
          second_category_name: p.second.category_id
            ? catMap.get(p.second.category_id) ?? null
            : null,
        })),
      });
    }
  );
}
