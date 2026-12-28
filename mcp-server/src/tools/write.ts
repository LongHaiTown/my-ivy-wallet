import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import crypto from "node:crypto";
import { z } from "zod";
import { computeBalancesReport } from "../domain/balances.js";
import { findPotentialDuplicatesForCandidate } from "../domain/duplicates.js";
import { resolveEntity } from "../domain/resolvers.js";
import {
  getConfiguredTimezone,
  parseInputDateTimeToUtcIso,
  toLocalDateTimeString,
} from "../domain/timezone.js";
import {
  getAuthedContext,
  loadWalletSnapshot,
  type AuthedContext,
} from "../supabase.js";
import type { TablesUpdate } from "../types/database.types.js";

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

async function computeAffectedBalances(
  ctx: AuthedContext,
  accountIds: string[]
): Promise<Array<{ id: string; name: string; balance: number }>> {
  const snap = await loadWalletSnapshot(ctx);
  const report = computeBalancesReport(snap.accounts, snap.transactions);
  const target = new Set(accountIds);
  return report.accounts
    .filter((a) => target.has(a.id))
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }));
}

export function registerWriteTools(server: McpServer): void {
  // 7. add_transaction
  server.tool(
    "add_transaction",
    "Insert a new INCOME or EXPENSE transaction with UUID v4, UTC updated_at, accent-insensitive account/category/tag resolution, pre-insert duplicate check, optional dry_run preview, and automatic post-write balance verification.",
    {
      account: z.string().describe("Account UUID or name"),
      type: z.enum(["INCOME", "EXPENSE"]),
      amount: z.number().positive("Amount must be greater than 0"),
      title: z.string().optional().describe("Short transaction title"),
      category: z
        .string()
        .optional()
        .describe("Optional category UUID or name"),
      tags: z
        .array(z.string())
        .optional()
        .describe("Optional list of tag UUIDs or names (e.g. ['#nec'])"),
      date_time: z
        .string()
        .optional()
        .describe(
          "Transaction datetime (YYYY-MM-DD, YYYY-MM-DDTHH:mm:ss, or ISO-8601 with offset; defaults to now)"
        ),
      description: z.string().optional(),
      dry_run: z
        .boolean()
        .optional()
        .default(false)
        .describe("If true, preview the resolved transaction without writing to Supabase"),
      force: z
        .boolean()
        .optional()
        .default(false)
        .describe("If true, bypass the pre-insert duplicate warning"),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();

      const account = resolveEntity(args.account, snap.accounts, "Account");
      const category = args.category
        ? resolveEntity(args.category, snap.categories, "Category")
        : null;
      const resolvedTags = (args.tags ?? []).map((t) =>
        resolveEntity(t, snap.tags, "Tag", { stripLeadingHash: true })
      );

      const dateTimeUtc = parseInputDateTimeToUtcIso(args.date_time, timeZone);
      const potentialDuplicates = findPotentialDuplicatesForCandidate(
        {
          account_id: account.id,
          type: args.type,
          amount: args.amount,
          title: args.title ?? null,
          category_id: category?.id ?? null,
          date_time: dateTimeUtc,
        },
        snap.transactions,
        { windowDays: 5, amountTolerance: 0.05, timeZone }
      );

      const beforeBalances = computeBalancesReport(
        snap.accounts,
        snap.transactions
      );
      const beforeBalance =
        beforeBalances.accounts.find((a) => a.id === account.id)?.balance ?? 0;
      const delta = args.type === "INCOME" ? args.amount : -args.amount;
      const projectedBalance = Math.round((beforeBalance + delta) * 10000) / 10000;

      const preview = {
        account_id: account.id,
        account_name: account.name,
        type: args.type,
        amount: args.amount,
        title: args.title ?? null,
        category_id: category?.id ?? null,
        category_name: category?.name ?? null,
        tags: resolvedTags.map((t) => t.name),
        date_time_utc: dateTimeUtc,
        local_date_time: toLocalDateTimeString(dateTimeUtc, timeZone),
        description: args.description ?? null,
      };

      if (args.dry_run) {
        return jsonResult({
          status: "dry_run",
          preview,
          balance_before: beforeBalance,
          balance_projected: projectedBalance,
          potential_duplicates: potentialDuplicates,
        });
      }

      if (potentialDuplicates.length > 0 && !args.force) {
        return jsonResult({
          status: "duplicate_warning",
          message:
            "Potential duplicate transaction(s) detected within 5 days and 5% amount tolerance. Review and re-run with force=true to insert anyway.",
          preview,
          potential_duplicates: potentialDuplicates,
        });
      }

      const id = crypto.randomUUID();
      const nowUtc = new Date().toISOString();

      const { error: insertErr } = await ctx.client.from("transactions").insert({
        id,
        user_id: ctx.userId,
        account_id: account.id,
        type: args.type,
        amount: args.amount,
        title: args.title ?? null,
        description: args.description ?? null,
        category_id: category?.id ?? null,
        date_time: dateTimeUtc,
        created_at: nowUtc,
        updated_at: nowUtc,
        deleted_at: null,
      });

      if (insertErr) {
        throw new Error(`Failed to insert transaction: ${insertErr.message}`);
      }

      if (resolvedTags.length > 0) {
        const tagRows = resolvedTags.map((tag) => ({
          user_id: ctx.userId,
          tag_id: tag.id,
          associated_id: id,
          created_at: nowUtc,
          updated_at: nowUtc,
          deleted_at: null,
        }));
        const { error: tagErr } = await ctx.client
          .from("tags_association")
          .upsert(tagRows, { onConflict: "user_id,tag_id,associated_id" });
        if (tagErr) {
          throw new Error(
            `Transaction ${id} created, but failed to attach tags: ${tagErr.message}`
          );
        }
      }

      const verifiedBalances = await computeAffectedBalances(ctx, [account.id]);

      return jsonResult({
        status: "created",
        id,
        transaction: preview,
        balance_before: beforeBalance,
        balance_verified: verifiedBalances[0]?.balance ?? projectedBalance,
      });
    }
  );

  // 8. add_transfer
  server.tool(
    "add_transfer",
    "Insert a TRANSFER transaction between two distinct accounts with optional to_amount conversion, dry_run preview, and post-write balance verification for both accounts.",
    {
      from_account: z.string().describe("Source account UUID or name"),
      to_account: z.string().describe("Destination account UUID or name"),
      amount: z.number().positive("Amount must be greater than 0"),
      to_amount: z
        .number()
        .positive()
        .optional()
        .describe("Optional destination amount (defaults to amount)"),
      title: z.string().optional(),
      date_time: z.string().optional(),
      description: z.string().optional(),
      dry_run: z.boolean().optional().default(false),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();

      const fromAcc = resolveEntity(args.from_account, snap.accounts, "Account");
      const toAcc = resolveEntity(args.to_account, snap.accounts, "Account");
      if (fromAcc.id === toAcc.id) {
        throw new Error(
          `Source and destination accounts must be different (both resolved to "${fromAcc.name}").`
        );
      }

      const dateTimeUtc = parseInputDateTimeToUtcIso(args.date_time, timeZone);
      const toAmount = args.to_amount ?? args.amount;

      const beforeReport = computeBalancesReport(snap.accounts, snap.transactions);
      const fromBefore =
        beforeReport.accounts.find((a) => a.id === fromAcc.id)?.balance ?? 0;
      const toBefore =
        beforeReport.accounts.find((a) => a.id === toAcc.id)?.balance ?? 0;

      const preview = {
        type: "TRANSFER",
        from_account_id: fromAcc.id,
        from_account_name: fromAcc.name,
        to_account_id: toAcc.id,
        to_account_name: toAcc.name,
        amount: args.amount,
        to_amount: toAmount,
        title: args.title ?? null,
        description: args.description ?? null,
        date_time_utc: dateTimeUtc,
        local_date_time: toLocalDateTimeString(dateTimeUtc, timeZone),
      };

      if (args.dry_run) {
        return jsonResult({
          status: "dry_run",
          preview,
          balances_before: {
            [fromAcc.name]: fromBefore,
            [toAcc.name]: toBefore,
          },
          balances_projected: {
            [fromAcc.name]: Math.round((fromBefore - args.amount) * 10000) / 10000,
            [toAcc.name]: Math.round((toBefore + toAmount) * 10000) / 10000,
          },
        });
      }

      const id = crypto.randomUUID();
      const nowUtc = new Date().toISOString();

      const { error } = await ctx.client.from("transactions").insert({
        id,
        user_id: ctx.userId,
        account_id: fromAcc.id,
        to_account_id: toAcc.id,
        type: "TRANSFER",
        amount: args.amount,
        to_amount: toAmount,
        title: args.title ?? null,
        description: args.description ?? null,
        date_time: dateTimeUtc,
        created_at: nowUtc,
        updated_at: nowUtc,
        deleted_at: null,
      });

      if (error) {
        throw new Error(`Failed to insert transfer: ${error.message}`);
      }

      const verified = await computeAffectedBalances(ctx, [fromAcc.id, toAcc.id]);

      return jsonResult({
        status: "created",
        id,
        transfer: preview,
        balances_verified: verified,
      });
    }
  );

  // 9. update_transaction
  server.tool(
    "update_transaction",
    "Update an existing active transaction by UUID, automatically bumping updated_at (UTC) and syncing tags_association (using soft-delete for removed tags). Supports dry_run preview.",
    {
      id: z.string().uuid("Transaction ID must be a valid UUID"),
      account: z.string().optional().describe("New account UUID or name"),
      to_account: z
        .string()
        .nullable()
        .optional()
        .describe("New destination account UUID or name (for TRANSFER)"),
      type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]).optional(),
      amount: z.number().positive().optional(),
      to_amount: z.number().positive().nullable().optional(),
      title: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      category: z
        .string()
        .nullable()
        .optional()
        .describe("New category UUID/name, or null to clear"),
      tags: z
        .array(z.string())
        .optional()
        .describe("Replace transaction tags with this list of tag UUIDs/names"),
      date_time: z.string().optional(),
      dry_run: z.boolean().optional().default(false),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);
      const timeZone = getConfiguredTimezone();

      const existing = snap.transactions.find((t) => t.id === args.id);
      if (!existing) {
        throw new Error(
          `Active transaction with ID "${args.id}" was not found (it may not exist or is already soft-deleted).`
        );
      }

      const nowUtc = new Date().toISOString();
      const patch: TablesUpdate<"transactions"> = {
        updated_at: nowUtc,
      };
      const affectedAccountIds = new Set<string>([existing.account_id]);
      if (existing.to_account_id) affectedAccountIds.add(existing.to_account_id);

      if (args.account !== undefined) {
        const resolved = resolveEntity(args.account, snap.accounts, "Account");
        patch.account_id = resolved.id;
        affectedAccountIds.add(resolved.id);
      }
      if (args.to_account !== undefined) {
        if (args.to_account === null) {
          patch.to_account_id = null;
        } else {
          const resolved = resolveEntity(args.to_account, snap.accounts, "Account");
          patch.to_account_id = resolved.id;
          affectedAccountIds.add(resolved.id);
        }
      }
      if (args.type !== undefined) patch.type = args.type;
      if (args.amount !== undefined) patch.amount = args.amount;
      if (args.to_amount !== undefined) patch.to_amount = args.to_amount;
      if (args.title !== undefined) patch.title = args.title;
      if (args.description !== undefined) patch.description = args.description;
      if (args.category !== undefined) {
        if (args.category === null) {
          patch.category_id = null;
        } else {
          const resolved = resolveEntity(args.category, snap.categories, "Category");
          patch.category_id = resolved.id;
        }
      }
      if (args.date_time !== undefined) {
        patch.date_time = parseInputDateTimeToUtcIso(args.date_time, timeZone);
      }

      const resolvedTags =
        args.tags !== undefined
          ? args.tags.map((t) =>
              resolveEntity(t, snap.tags, "Tag", { stripLeadingHash: true })
            )
          : undefined;

      if (args.dry_run) {
        return jsonResult({
          status: "dry_run",
          id: args.id,
          before: existing,
          patch,
          tags_replacement: resolvedTags?.map((t) => t.name),
        });
      }

      const { error: updateErr } = await ctx.client
        .from("transactions")
        .update(patch)
        .eq("id", args.id)
        .is("deleted_at", null);

      if (updateErr) {
        throw new Error(`Failed to update transaction: ${updateErr.message}`);
      }

      if (resolvedTags !== undefined) {
        const currentAssocs = snap.tagAssociations.filter(
          (a) => a.associated_id === args.id
        );
        const desiredIds = new Set(resolvedTags.map((t) => t.id));
        const toSoftDelete = currentAssocs
          .filter((a) => !desiredIds.has(a.tag_id))
          .map((a) => a.tag_id);

        if (toSoftDelete.length > 0) {
          const { error: delTagErr } = await ctx.client
            .from("tags_association")
            .update({ deleted_at: nowUtc, updated_at: nowUtc })
            .eq("associated_id", args.id)
            .in("tag_id", toSoftDelete)
            .is("deleted_at", null);
          if (delTagErr) {
            throw new Error(
              `Transaction updated, but failed to soft-delete removed tags: ${delTagErr.message}`
            );
          }
        }

        if (resolvedTags.length > 0) {
          const upsertRows = resolvedTags.map((tag) => ({
            user_id: ctx.userId,
            tag_id: tag.id,
            associated_id: args.id,
            updated_at: nowUtc,
            deleted_at: null,
          }));
          const { error: upsertTagErr } = await ctx.client
            .from("tags_association")
            .upsert(upsertRows, { onConflict: "user_id,tag_id,associated_id" });
          if (upsertTagErr) {
            throw new Error(
              `Transaction updated, but failed to attach tags: ${upsertTagErr.message}`
            );
          }
        }
      }

      const verified = await computeAffectedBalances(
        ctx,
        Array.from(affectedAccountIds)
      );

      return jsonResult({
        status: "updated",
        id: args.id,
        patch,
        tags: resolvedTags?.map((t) => t.name),
        balances_verified: verified,
      });
    }
  );

  // 10. soft_delete_transaction
  server.tool(
    "soft_delete_transaction",
    "Safely soft-delete a transaction by setting deleted_at = NOW() and updated_at = NOW() on both transactions and tags_association (never hard-deletes). Supports dry_run preview and returns verified updated balances.",
    {
      id: z.string().uuid("Transaction ID must be a valid UUID"),
      dry_run: z.boolean().optional().default(false),
    },
    async (args) => {
      const ctx = await getAuthedContext();
      const snap = await loadWalletSnapshot(ctx);

      const existing = snap.transactions.find((t) => t.id === args.id);
      if (!existing) {
        throw new Error(
          `Active transaction with ID "${args.id}" was not found (it may not exist or is already soft-deleted).`
        );
      }

      const affectedAccountIds = [existing.account_id];
      if (existing.to_account_id) affectedAccountIds.push(existing.to_account_id);

      const accMap = new Map(snap.accounts.map((a) => [a.id, a.name]));

      if (args.dry_run) {
        return jsonResult({
          status: "dry_run",
          will_soft_delete: {
            id: existing.id,
            type: existing.type,
            amount: Number(existing.amount),
            account_name: accMap.get(existing.account_id) ?? null,
            to_account_name: existing.to_account_id
              ? accMap.get(existing.to_account_id) ?? null
              : null,
            title: existing.title,
            date_time: existing.date_time,
          },
        });
      }

      const nowUtc = new Date().toISOString();

      const { error: txErr } = await ctx.client
        .from("transactions")
        .update({ deleted_at: nowUtc, updated_at: nowUtc })
        .eq("id", args.id)
        .is("deleted_at", null);

      if (txErr) {
        throw new Error(`Failed to soft-delete transaction: ${txErr.message}`);
      }

      const { error: tagErr } = await ctx.client
        .from("tags_association")
        .update({ deleted_at: nowUtc, updated_at: nowUtc })
        .eq("associated_id", args.id)
        .is("deleted_at", null);

      if (tagErr) {
        throw new Error(
          `Transaction soft-deleted, but failed to soft-delete tag associations: ${tagErr.message}`
        );
      }

      const verified = await computeAffectedBalances(ctx, affectedAccountIds);

      return jsonResult({
        status: "soft_deleted",
        id: args.id,
        deleted_at: nowUtc,
        balances_verified: verified,
      });
    }
  );
}
