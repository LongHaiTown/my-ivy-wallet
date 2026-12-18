import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  ArrowUpRight,
  ArrowDownRight,
  ArrowLeftRight,
  Target,
  ArrowRight,
} from "lucide-react";
import type {
  AccountRow,
  AccountWithBalance,
  BudgetProgress,
  CategoryRow,
  CategorySpendPoint,
  MonthlyPoint,
  TransactionRow,
} from "@/lib/finance";
import {
  argbIntToHex,
  formatDateTimeVi,
  formatDisplayAmount,
  getContrastColor,
  HIDDEN_AMOUNT_MASK,
} from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { OverviewCharts } from "@/components/OverviewCharts";
import { IvyColorBadge, IvyIcon } from "@/components/IvyIcon";

interface Props {
  accounts: AccountRow[];
  accountsWithBalance: AccountWithBalance[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  availableBalance: number;
  savingBalance: number;
  totalNetWorth: number;
  activeMonthLabel: string;
  monthly: {
    income: number;
    expense: number;
    net: number;
    savingsRate: number;
    count: number;
  };
  trend6m: MonthlyPoint[];
  categorySpending: CategorySpendPoint[];
  budgetsProgress: BudgetProgress[];
  onNavigateTransactions: () => void;
  onEditTransaction: (tx: TransactionRow) => void;
}

export function OverviewView({
  accounts,
  accountsWithBalance,
  categories,
  transactions,
  availableBalance,
  savingBalance,
  totalNetWorth,
  activeMonthLabel,
  monthly,
  trend6m,
  categorySpending,
  budgetsProgress,
  onNavigateTransactions,
  onEditTransaction,
}: Props) {
  const {
    settings: { defaultCurrency, hideBalance, hideIncome },
  } = useSettings();
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const recentTransactions = transactions
    .filter((t) => t.date_time !== null)
    .slice(0, 15);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className="rounded-2xl p-5 text-white shadow-md"
          style={{
            background: "linear-gradient(135deg, #5C3DF5 0%, #7B62F5 100%)",
          }}
        >
          <div className="flex items-center justify-between text-white/80 text-xs mb-2">
            <span>Số dư khả dụng</span>
            <Wallet className="h-4 w-4 text-white" />
          </div>
          <div className="text-2xl font-bold tracking-tight tabular-nums">
            {formatDisplayAmount(availableBalance, defaultCurrency, hideBalance)}
          </div>
          <p className="text-xs text-white/80 mt-1">
            Tổng tài sản:{" "}
            <span className="text-white font-semibold">
              {formatDisplayAmount(totalNetWorth, defaultCurrency, hideBalance)}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)] text-xs mb-2">
            <span>Tiết kiệm & Tích lũy</span>
            <PiggyBank className="h-4 w-4 text-[#3193F5]" />
          </div>
          <div className="text-2xl font-bold tracking-tight tabular-nums text-[#3193F5]">
            {formatDisplayAmount(savingBalance, defaultCurrency, hideBalance)}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {accountsWithBalance.filter((a) => !a.include_in_balance).length} ví tiết kiệm
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)] text-xs mb-2">
            <span>Thu nhập ({activeMonthLabel})</span>
            <TrendingUp className="h-4 w-4 text-[#12B880]" />
          </div>
          <div className="text-2xl font-bold tracking-tight tabular-nums text-[#12B880]">
            {hideBalance || hideIncome
              ? HIDDEN_AMOUNT_MASK
              : `+${formatDisplayAmount(monthly.income, defaultCurrency, false)}`}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Tỷ lệ tiết kiệm:{" "}
            <span className="text-[var(--text-primary)] font-semibold">
              {hideIncome ? HIDDEN_AMOUNT_MASK : `${monthly.savingsRate}%`}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)] text-xs mb-2">
            <span>Chi tiêu ({activeMonthLabel})</span>
            <TrendingDown className="h-4 w-4 text-[#F53D3D]" />
          </div>
          <div className="text-2xl font-bold tracking-tight tabular-nums text-[#F53D3D]">
            {hideBalance
              ? HIDDEN_AMOUNT_MASK
              : `-${formatDisplayAmount(monthly.expense, defaultCurrency, false)}`}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Dòng tiền ròng:{" "}
            <span
              className={
                monthly.net >= 0
                  ? "text-[#12B880] font-semibold"
                  : "text-[#F53D3D] font-semibold"
              }
            >
              {hideBalance || hideIncome
                ? HIDDEN_AMOUNT_MASK
                : `${monthly.net >= 0 ? "+" : ""}${formatDisplayAmount(
                    monthly.net,
                    defaultCurrency,
                    false
                  )}`}
            </span>
          </p>
        </div>
      </section>

      {/* Accounts (Ivy-styled colored cards) & Budgets */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-base font-bold text-[var(--text-primary)] mb-4">
            Danh sách Tài khoản ({accountsWithBalance.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {accountsWithBalance.map((acc) => {
              const hex = argbIntToHex(acc.color);
              const fg = getContrastColor(hex);
              return (
                <div
                  key={acc.id}
                  className="rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-sm transition hover:scale-[1.01]"
                  style={{
                    backgroundColor: hex,
                    color: fg,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor:
                            fg === "#FAFAFC"
                              ? "rgba(255,255,255,0.18)"
                              : "rgba(9,9,10,0.12)",
                        }}
                      >
                        <IvyIcon
                          name={acc.icon}
                          className="h-5 w-5"
                          fallback="account"
                        />
                      </span>
                      <span className="text-sm font-bold truncate">
                        {acc.name}
                      </span>
                    </div>
                    {!acc.include_in_balance && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0"
                        style={{
                          backgroundColor:
                            fg === "#FAFAFC"
                              ? "rgba(255,255,255,0.22)"
                              : "rgba(9,9,10,0.14)",
                        }}
                      >
                        Saving
                      </span>
                    )}
                  </div>
                  <div className="text-lg font-extrabold tabular-nums">
                    {formatDisplayAmount(
                      acc.balance,
                      acc.currency || defaultCurrency,
                      hideBalance
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Ngân sách
            </h2>
            <Target className="h-4 w-4 text-[#F57A3D]" />
          </div>
          {budgetsProgress.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Chưa có ngân sách nào.</p>
          ) : (
            <div className="space-y-4">
              {budgetsProgress.map(({ budget, spent, percent }) => {
                const over = percent > 100;
                return (
                  <div key={budget.id} className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {budget.name}
                      </span>
                      <span
                        className={
                          over
                            ? "text-[#F53D3D] font-bold"
                            : "text-[#12B880] font-bold"
                        }
                      >
                        {percent}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-variant)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, percent)}%`,
                          backgroundColor: over ? "#F53D3D" : "#12B880",
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                      <span>
                        Đã chi:{" "}
                        {formatDisplayAmount(spent, defaultCurrency, hideBalance)}
                      </span>
                      <span>
                        Hạn mức:{" "}
                        {formatDisplayAmount(
                          Number(budget.amount),
                          defaultCurrency,
                          hideBalance
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Charts */}
      <OverviewCharts
        monthlyTrend={trend6m}
        categorySpending={categorySpending}
        monthLabel={activeMonthLabel}
      />

      {/* Recent Transactions */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Giao dịch gần đây (15 mới nhất)
          </h2>
          <button
            type="button"
            onClick={onNavigateTransactions}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5C3DF5] dark:text-[#9987F5] hover:underline cursor-pointer"
          >
            Xem tất cả & Thêm giao dịch
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-[var(--text-muted)]">
                <th className="pb-3 font-medium">Thời gian</th>
                <th className="pb-3 font-medium">Nội dung</th>
                <th className="pb-3 font-medium">Danh mục</th>
                <th className="pb-3 font-medium">Tài khoản</th>
                <th className="pb-3 font-medium text-right">Số tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {recentTransactions.map((tx) => {
                const acc = accountMap.get(tx.account_id);
                const toAcc = tx.to_account_id
                  ? accountMap.get(tx.to_account_id)
                  : undefined;
                const cat = tx.category_id
                  ? categoryMap.get(tx.category_id)
                  : undefined;
                const amt = Number(tx.amount) || 0;

                return (
                  <tr
                    key={tx.id}
                    onClick={() => onEditTransaction(tx)}
                    className="hover:bg-[var(--bg-surface-variant)]/60 transition cursor-pointer"
                  >
                    <td className="py-3 pr-4 text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {formatDateTimeVi(tx.date_time)}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        {tx.type === "INCOME" && (
                          <ArrowDownRight className="h-4 w-4 text-[#12B880] shrink-0" />
                        )}
                        {tx.type === "EXPENSE" && (
                          <ArrowUpRight className="h-4 w-4 text-[#F53D3D] shrink-0" />
                        )}
                        {tx.type === "TRANSFER" && (
                          <ArrowLeftRight className="h-4 w-4 text-[#3193F5] shrink-0" />
                        )}
                        <span className="font-semibold text-[var(--text-primary)]">
                          {tx.title || cat?.name || tx.type}
                        </span>
                      </div>
                      {tx.description && (
                        <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-1">
                          {tx.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {cat ? (
                        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] pl-1 pr-2.5 py-0.5 text-xs font-medium text-[var(--text-primary)]">
                          <IvyColorBadge
                            colorHex={argbIntToHex(cat.color)}
                            icon={cat.icon}
                            size="sm"
                            fallback="category"
                          />
                          {cat.name}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {tx.type === "TRANSFER"
                        ? `${acc?.name ?? "?"} → ${toAcc?.name ?? "?"}`
                        : acc?.name ?? "?"}
                    </td>
                    <td
                      className={`py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                        tx.type === "INCOME"
                          ? "text-[#12B880]"
                          : tx.type === "EXPENSE"
                            ? "text-[#F53D3D]"
                            : "text-[#3193F5]"
                      }`}
                    >
                      {hideBalance
                        ? HIDDEN_AMOUNT_MASK
                        : `${
                            tx.type === "INCOME"
                              ? "+"
                              : tx.type === "EXPENSE"
                                ? "-"
                                : ""
                          }${formatDisplayAmount(
                            amt,
                            acc?.currency || defaultCurrency,
                            false
                          )}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
