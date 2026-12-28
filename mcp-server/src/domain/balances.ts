import {
  getConfiguredTimezone,
  getFinancialPeriodKeyInTimezone,
} from "./timezone.js";

export interface AccountLike {
  id: string;
  name: string;
  currency: string | null;
  include_in_balance: boolean;
  order_num: number;
  deleted_at: string | null;
}

export interface CategoryLike {
  id: string;
  name: string;
  deleted_at: string | null;
}

export interface TagLike {
  id: string;
  name: string;
  deleted_at: string | null;
}

export interface TagAssociationLike {
  tag_id: string;
  associated_id: string;
  deleted_at: string | null;
}

export interface BudgetLike {
  id: string;
  name: string;
  amount: number;
  category_ids: string[];
  account_ids: string[];
  order_id: number;
  deleted_at: string | null;
}

export interface TransactionLike {
  id: string;
  account_id: string;
  type: string; // 'INCOME' | 'EXPENSE' | 'TRANSFER'
  amount: number;
  to_account_id: string | null;
  to_amount: number | null;
  title: string | null;
  description: string | null;
  date_time: string | null;
  category_id: string | null;
  due_date: string | null;
  deleted_at: string | null;
}

export interface AccountBalanceItem {
  id: string;
  name: string;
  currency: string | null;
  include_in_balance: boolean;
  balance: number;
}

export interface BalancesReport {
  accounts: AccountBalanceItem[];
  available_balance: number;
  excluded_balance: number;
  total_net_worth: number;
}

export interface PeriodOptions {
  startDayOfMonth?: number;
  timeZone?: string;
}

export interface MonthlySummaryReport {
  month: string;
  start_day_of_month: number;
  time_zone: string;
  income: number;
  expense: number;
  net: number;
  savings_rate_percent: number;
  transaction_count: number;
}

export interface SpendingBreakdownItem {
  id: string;
  name: string;
  amount: number;
  share_percent: number;
  transaction_count: number;
}

export interface BudgetProgressItem {
  id: string;
  name: string;
  limit: number;
  spent: number;
  remaining: number;
  percent_used: number;
  is_over_budget: boolean;
}

/**
 * Validates that a transaction is active, completed (not a planned/due_date item),
 * has a positive finite amount, and references active accounts.
 */
export function isCountableTransaction(
  tx: TransactionLike,
  activeAccountIds: Set<string>
): boolean {
  if (tx.deleted_at !== null) return false;
  if (!tx.date_time) return false; // Exclude planned transactions (due_date only)
  if (!activeAccountIds.has(tx.account_id)) return false;

  const amt = Number(tx.amount);
  if (!Number.isFinite(amt) || amt <= 0) return false;

  if (tx.type === "TRANSFER") {
    if (
      !tx.to_account_id ||
      tx.to_account_id === tx.account_id ||
      !activeAccountIds.has(tx.to_account_id)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Computes canonical account balances matching Ivy Wallet Android & Desktop:
 * - INCOME (account_id = acc) -> +amount
 * - EXPENSE (account_id = acc) -> -amount
 * - TRANSFER (account_id = acc) -> -amount
 * - TRANSFER (to_account_id = acc) -> +COALESCE(to_amount, amount)
 */
export function computeBalancesReport(
  accounts: AccountLike[],
  transactions: TransactionLike[]
): BalancesReport {
  const activeAccounts = accounts
    .filter((a) => a.deleted_at === null)
    .sort((a, b) => a.order_num - b.order_num);

  const balances = new Map<string, number>();
  const activeIds = new Set<string>();
  for (const acc of activeAccounts) {
    balances.set(acc.id, 0);
    activeIds.add(acc.id);
  }

  for (const tx of transactions) {
    if (!isCountableTransaction(tx, activeIds)) continue;
    const amt = Number(tx.amount);

    if (tx.type === "INCOME") {
      balances.set(tx.account_id, (balances.get(tx.account_id) ?? 0) + amt);
    } else if (tx.type === "EXPENSE") {
      balances.set(tx.account_id, (balances.get(tx.account_id) ?? 0) - amt);
    } else if (tx.type === "TRANSFER" && tx.to_account_id) {
      const toAmt =
        tx.to_amount !== null && Number.isFinite(Number(tx.to_amount)) && Number(tx.to_amount) > 0
          ? Number(tx.to_amount)
          : amt;
      balances.set(tx.account_id, (balances.get(tx.account_id) ?? 0) - amt);
      balances.set(
        tx.to_account_id,
        (balances.get(tx.to_account_id) ?? 0) + toAmt
      );
    }
  }

  let availableBalance = 0;
  let excludedBalance = 0;

  const items: AccountBalanceItem[] = activeAccounts.map((acc) => {
    const balance = roundMoney(balances.get(acc.id) ?? 0);
    if (acc.include_in_balance) {
      availableBalance += balance;
    } else {
      excludedBalance += balance;
    }
    return {
      id: acc.id,
      name: acc.name,
      currency: acc.currency,
      include_in_balance: acc.include_in_balance,
      balance,
    };
  });

  availableBalance = roundMoney(availableBalance);
  excludedBalance = roundMoney(excludedBalance);

  return {
    accounts: items,
    available_balance: availableBalance,
    excluded_balance: excludedBalance,
    total_net_worth: roundMoney(availableBalance + excludedBalance),
  };
}

export function computeMonthlySummary(
  transactions: TransactionLike[],
  targetMonth: string,
  options?: PeriodOptions
): MonthlySummaryReport {
  const startDay = Math.min(28, Math.max(1, Math.trunc(options?.startDayOfMonth ?? 1)));
  const timeZone = options?.timeZone ?? getConfiguredTimezone();

  let income = 0;
  let expense = 0;
  let count = 0;

  for (const tx of transactions) {
    if (tx.deleted_at !== null || !tx.date_time) continue;
    const periodKey = getFinancialPeriodKeyInTimezone(tx.date_time, startDay, timeZone);
    if (periodKey !== targetMonth) continue;

    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;

    if (tx.type === "INCOME") {
      income += amt;
      count++;
    } else if (tx.type === "EXPENSE") {
      expense += amt;
      count++;
    }
  }

  income = roundMoney(income);
  expense = roundMoney(expense);
  const net = roundMoney(income - expense);
  const savingsRate = income > 0 ? Math.round((net / income) * 1000) / 10 : 0;

  return {
    month: targetMonth,
    start_day_of_month: startDay,
    time_zone: timeZone,
    income,
    expense,
    net,
    savings_rate_percent: savingsRate,
    transaction_count: count,
  };
}

export function computeSpendingBreakdown(
  transactions: TransactionLike[],
  categories: CategoryLike[],
  tags: TagLike[],
  tagAssociations: TagAssociationLike[],
  targetMonth: string,
  groupBy: "category" | "jar_tag",
  options?: PeriodOptions
): { total_expense: number; items: SpendingBreakdownItem[] } {
  const startDay = Math.min(28, Math.max(1, Math.trunc(options?.startDayOfMonth ?? 1)));
  const timeZone = options?.timeZone ?? getConfiguredTimezone();

  const catMap = new Map(
    categories.filter((c) => c.deleted_at === null).map((c) => [c.id, c.name])
  );
  const tagMap = new Map(
    tags.filter((t) => t.deleted_at === null).map((t) => [t.id, t.name])
  );

  // Map transactionId -> list of active tag IDs
  const txTags = new Map<string, string[]>();
  for (const assoc of tagAssociations) {
    if (assoc.deleted_at !== null) continue;
    if (!tagMap.has(assoc.tag_id)) continue;
    const list = txTags.get(assoc.associated_id) ?? [];
    list.push(assoc.tag_id);
    txTags.set(assoc.associated_id, list);
  }

  const buckets = new Map<string, { name: string; amount: number; count: number }>();
  let totalExpense = 0;

  for (const tx of transactions) {
    if (tx.deleted_at !== null || !tx.date_time || tx.type !== "EXPENSE") continue;
    if (getFinancialPeriodKeyInTimezone(tx.date_time, startDay, timeZone) !== targetMonth) {
      continue;
    }
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;

    totalExpense += amt;

    if (groupBy === "category") {
      const id = tx.category_id && catMap.has(tx.category_id) ? tx.category_id : "uncategorized";
      const name = id === "uncategorized" ? "Uncategorized" : catMap.get(id)!;
      const cur = buckets.get(id) ?? { name, amount: 0, count: 0 };
      cur.amount += amt;
      cur.count++;
      buckets.set(id, cur);
    } else {
      const assignedTagIds = txTags.get(tx.id) ?? [];
      if (assignedTagIds.length === 0) {
        const cur = buckets.get("untagged") ?? { name: "Untagged", amount: 0, count: 0 };
        cur.amount += amt;
        cur.count++;
        buckets.set("untagged", cur);
      } else {
        for (const tagId of assignedTagIds) {
          const name = tagMap.get(tagId) ?? "Unknown Tag";
          const cur = buckets.get(tagId) ?? { name, amount: 0, count: 0 };
          cur.amount += amt;
          cur.count++;
          buckets.set(tagId, cur);
        }
      }
    }
  }

  totalExpense = roundMoney(totalExpense);
  const items: SpendingBreakdownItem[] = Array.from(buckets.entries())
    .map(([id, b]) => ({
      id,
      name: b.name,
      amount: roundMoney(b.amount),
      share_percent:
        totalExpense > 0 ? Math.round((b.amount / totalExpense) * 1000) / 10 : 0,
      transaction_count: b.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  return { total_expense: totalExpense, items };
}

export function computeBudgetsProgress(
  budgets: BudgetLike[],
  transactions: TransactionLike[],
  targetMonth: string,
  options?: PeriodOptions
): BudgetProgressItem[] {
  const startDay = Math.min(28, Math.max(1, Math.trunc(options?.startDayOfMonth ?? 1)));
  const timeZone = options?.timeZone ?? getConfiguredTimezone();

  const activeBudgets = budgets
    .filter((b) => b.deleted_at === null)
    .sort((a, b) => a.order_id - b.order_id);

  return activeBudgets.map((budget) => {
    const catSet = new Set(budget.category_ids ?? []);
    const accSet = new Set(budget.account_ids ?? []);
    let spent = 0;

    for (const tx of transactions) {
      if (tx.deleted_at !== null || !tx.date_time || tx.type !== "EXPENSE") continue;
      if (getFinancialPeriodKeyInTimezone(tx.date_time, startDay, timeZone) !== targetMonth) {
        continue;
      }
      const amt = Number(tx.amount);
      if (!Number.isFinite(amt) || amt <= 0) continue;

      const catMatch = catSet.size === 0 || (tx.category_id !== null && catSet.has(tx.category_id));
      const accMatch = accSet.size === 0 || accSet.has(tx.account_id);
      if (catMatch && accMatch) {
        spent += amt;
      }
    }

    const limit = roundMoney(Number(budget.amount) || 0);
    spent = roundMoney(spent);
    const remaining = roundMoney(limit - spent);
    const percentUsed = limit > 0 ? Math.round((spent / limit) * 1000) / 10 : 0;

    return {
      id: budget.id,
      name: budget.name,
      limit,
      spent,
      remaining,
      percent_used: percentUsed,
      is_over_budget: spent > limit,
    };
  });
}

function roundMoney(value: number): number {
  return Math.round(value * 10000) / 10000;
}
