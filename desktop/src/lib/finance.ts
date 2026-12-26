import type { Tables } from "@/types/database.types";
import type { AppLanguage } from "@/lib/i18n/types";

export type AccountRow = Tables<"accounts">;
export type CategoryRow = Tables<"categories">;
export type TransactionRow = Tables<"transactions">;
export type BudgetRow = Tables<"budgets">;
export type TagRow = Tables<"tags">;

export interface AccountWithBalance extends AccountRow {
  balance: number;
}

export interface MonthlyPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface CategorySpendPoint {
  categoryId: string;
  name: string;
  color: string;
  icon: string | null;
  amount: number;
}

export interface BudgetProgress {
  budget: BudgetRow;
  spent: number;
  percent: number;
}

export function isValidAndroidTransaction(
  tx: TransactionRow,
  activeAccountIds: Set<string>
): boolean {
  if (tx.deleted_at !== null) return false;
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

export function computeAccountBalances(
  accounts: AccountRow[],
  transactions: TransactionRow[]
): AccountWithBalance[] {
  const balances = new Map<string, number>();
  const activeAccountIds = new Set<string>();
  for (const acc of accounts) {
    balances.set(acc.id, 0);
    activeAccountIds.add(acc.id);
  }

  for (const tx of transactions) {
    if (!tx.date_time || !isValidAndroidTransaction(tx, activeAccountIds)) {
      continue;
    }
    const amt = Number(tx.amount) || 0;
    if (tx.type === "INCOME") {
      balances.set(tx.account_id, (balances.get(tx.account_id) ?? 0) + amt);
    } else if (tx.type === "EXPENSE") {
      balances.set(tx.account_id, (balances.get(tx.account_id) ?? 0) - amt);
    } else if (tx.type === "TRANSFER" && tx.to_account_id) {
      const toAmt =
        tx.to_amount !== null && Number(tx.to_amount) > 0
          ? Number(tx.to_amount)
          : amt;
      balances.set(tx.account_id, (balances.get(tx.account_id) ?? 0) - amt);
      balances.set(
        tx.to_account_id,
        (balances.get(tx.to_account_id) ?? 0) + toAmt
      );
    }
  }

  return accounts.map((acc) => ({
    ...acc,
    balance: balances.get(acc.id) ?? 0,
  }));
}

export interface FinancialPeriodOptions {
  startDayOfMonth?: number;
  treatTransfersAsIncomeExpense?: boolean;
  lang?: AppLanguage;
}

export function getMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getFinancialPeriodKey(
  date: Date,
  startDayOfMonth = 1
): string {
  const startDay = Math.min(28, Math.max(1, Math.trunc(startDayOfMonth || 1)));
  if (startDay <= 1) return getMonthKey(date);
  if (date.getDate() >= startDay) return getMonthKey(date);
  return getMonthKey(new Date(date.getFullYear(), date.getMonth() - 1, 1));
}

const EN_MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatFinancialPeriodLabel(
  periodKey: string,
  startDayOfMonth = 1,
  lang: AppLanguage = "vi"
): string {
  const [yearStr, monthStr] = periodKey.split("-");
  const month = Number(monthStr);
  const year = Number(yearStr);
  const startDay = Math.min(28, Math.max(1, Math.trunc(startDayOfMonth || 1)));
  if (!Number.isFinite(month) || !Number.isFinite(year)) return periodKey;
  if (lang === "en") {
    const mName = EN_MONTH_SHORT[month - 1] ?? String(month);
    if (startDay <= 1) return `${mName} ${year}`;
    return `${mName} ${year} (from day ${startDay})`;
  }
  if (startDay <= 1) return `Tháng ${month}/${year}`;
  return `Kỳ ${month}/${year} (từ ngày ${startDay})`;
}

export function shiftPeriodKey(periodKey: string, deltaMonths: number): string {
  const [yearStr, monthStr] = periodKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + deltaMonths);
    return getMonthKey(fallback);
  }
  return getMonthKey(new Date(year, month - 1 + deltaMonths, 1));
}

export function periodKeyToReferenceDate(
  periodKey: string,
  startDayOfMonth = 1
): Date {
  const [yearStr, monthStr] = periodKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const startDay = Math.min(28, Math.max(1, Math.trunc(startDayOfMonth || 1)));
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return new Date();
  }
  return new Date(year, month - 1, startDay);
}

export function computePeriodPacePercent(
  periodKey: string,
  startDayOfMonth = 1,
  now = new Date()
): number | null {
  const startDay = Math.min(28, Math.max(1, Math.trunc(startDayOfMonth || 1)));
  if (periodKey !== getFinancialPeriodKey(now, startDay)) return null;
  const [yearStr, monthStr] = periodKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
  const start = new Date(year, month - 1, startDay).getTime();
  const end = new Date(year, month, startDay).getTime();
  if (end <= start) return null;
  return Math.min(100, Math.max(0, Math.round(((now.getTime() - start) / (end - start)) * 100)));
}

export function computeMomDeltaPercent(
  current: number,
  previous: number
): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function computeAccountPeriodFlows(
  transactions: TransactionRow[],
  targetMonthKey: string,
  options?: FinancialPeriodOptions
): Record<string, { income: number; expense: number }> {
  const startDayOfMonth = options?.startDayOfMonth ?? 1;
  const treatTransfers = options?.treatTransfersAsIncomeExpense ?? false;
  const flows: Record<string, { income: number; expense: number }> = {};

  const ensure = (id: string) => {
    if (!flows[id]) {
      flows[id] = { income: 0, expense: 0 };
    }
    return flows[id];
  };

  for (const tx of transactions) {
    if (tx.deleted_at || !tx.date_time) continue;
    const mk = getFinancialPeriodKey(new Date(tx.date_time), startDayOfMonth);
    if (mk !== targetMonthKey) continue;
    const amt = Number(tx.amount) || 0;
    if (tx.type === "INCOME") {
      ensure(tx.account_id).income += amt;
    } else if (tx.type === "EXPENSE") {
      ensure(tx.account_id).expense += amt;
    } else if (treatTransfers && tx.type === "TRANSFER") {
      ensure(tx.account_id).expense += amt;
      if (tx.to_account_id) {
        const toAmt = tx.to_amount !== null ? Number(tx.to_amount) || 0 : amt;
        ensure(tx.to_account_id).income += toAmt;
      }
    }
  }

  return flows;
}

export function computeMonthlySummary(
  transactions: TransactionRow[],
  targetMonthKey: string,
  options?: FinancialPeriodOptions
) {
  const startDayOfMonth = options?.startDayOfMonth ?? 1;
  const treatTransfers = options?.treatTransfersAsIncomeExpense ?? false;
  let income = 0;
  let expense = 0;
  let count = 0;

  for (const tx of transactions) {
    if (tx.deleted_at || !tx.date_time) continue;
    const mk = getFinancialPeriodKey(new Date(tx.date_time), startDayOfMonth);
    if (mk !== targetMonthKey) continue;
    const amt = Number(tx.amount) || 0;
    if (tx.type === "INCOME") {
      income += amt;
      count++;
    } else if (tx.type === "EXPENSE") {
      expense += amt;
      count++;
    } else if (treatTransfers && tx.type === "TRANSFER") {
      expense += amt;
      income += tx.to_amount !== null ? Number(tx.to_amount) || 0 : amt;
      count++;
    }
  }

  const net = income - expense;
  const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;
  return { income, expense, net, savingsRate, count };
}

export function computeLast6MonthsTrend(
  transactions: TransactionRow[],
  referenceDate: Date,
  options?: FinancialPeriodOptions
): MonthlyPoint[] {
  const startDayOfMonth = options?.startDayOfMonth ?? 1;
  const treatTransfers = options?.treatTransfersAsIncomeExpense ?? false;
  const buckets = new Map<string, MonthlyPoint>();
  const order: string[] = [];

  const anchorKey = getFinancialPeriodKey(referenceDate, startDayOfMonth);
  const [anchorYearStr, anchorMonthStr] = anchorKey.split("-");
  const anchorYear = Number(anchorYearStr) || referenceDate.getFullYear();
  const anchorMonthIndex = (Number(anchorMonthStr) || referenceDate.getMonth() + 1) - 1;

  const lang = options?.lang ?? "vi";
  for (let i = 5; i >= 0; i--) {
    const d = new Date(anchorYear, anchorMonthIndex - i, 1);
    const key = getMonthKey(d);
    const yr = String(d.getFullYear()).slice(-2);
    const label =
      lang === "en"
        ? `${EN_MONTH_SHORT[d.getMonth()]} ${yr}`
        : `T${d.getMonth() + 1}/${yr}`;
    buckets.set(key, { monthKey: key, label, income: 0, expense: 0, net: 0 });
    order.push(key);
  }

  for (const tx of transactions) {
    if (tx.deleted_at || !tx.date_time) continue;
    const key = getFinancialPeriodKey(new Date(tx.date_time), startDayOfMonth);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    const amt = Number(tx.amount) || 0;
    if (tx.type === "INCOME") bucket.income += amt;
    else if (tx.type === "EXPENSE") bucket.expense += amt;
    else if (treatTransfers && tx.type === "TRANSFER") {
      bucket.expense += amt;
      bucket.income += tx.to_amount !== null ? Number(tx.to_amount) || 0 : amt;
    }
  }

  return order.map((k) => {
    const b = buckets.get(k)!;
    b.net = b.income - b.expense;
    return b;
  });
}

export function computeCategorySpending(
  transactions: TransactionRow[],
  categories: CategoryRow[],
  targetMonthKey: string,
  argbToHex: (c: number | null) => string,
  startDayOfMonth = 1,
  uncategorizedLabel = "Uncategorized"
): CategorySpendPoint[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.deleted_at || !tx.date_time || tx.type !== "EXPENSE") continue;
    if (
      getFinancialPeriodKey(new Date(tx.date_time), startDayOfMonth) !==
      targetMonthKey
    ) {
      continue;
    }
    const cid = tx.category_id ?? "uncategorized";
    totals.set(cid, (totals.get(cid) ?? 0) + (Number(tx.amount) || 0));
  }

  return Array.from(totals.entries())
    .map(([categoryId, amount]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? uncategorizedLabel,
        color: cat ? argbToHex(cat.color) : "#74747A",
        icon: cat?.icon ?? null,
        amount,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export function computeBudgetsProgress(
  budgets: BudgetRow[],
  transactions: TransactionRow[],
  targetMonthKey: string,
  startDayOfMonth = 1
): BudgetProgress[] {
  return budgets.map((budget) => {
    const catSet = new Set(budget.category_ids ?? []);
    const accSet = new Set(budget.account_ids ?? []);
    let spent = 0;

    for (const tx of transactions) {
      if (tx.deleted_at || !tx.date_time || tx.type !== "EXPENSE") continue;
      if (
        getFinancialPeriodKey(new Date(tx.date_time), startDayOfMonth) !==
        targetMonthKey
      ) {
        continue;
      }
      const catMatch = catSet.size === 0 || (tx.category_id && catSet.has(tx.category_id));
      const accMatch = accSet.size === 0 || accSet.has(tx.account_id);
      if (catMatch && accMatch) {
        spent += Number(tx.amount) || 0;
      }
    }

    const limit = Number(budget.amount) || 1;
    const percent = Math.min(999, Math.round((spent / limit) * 100));
    return { budget, spent, percent };
  });
}
