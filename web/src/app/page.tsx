import Link from "next/link";
import { redirect } from "next/navigation";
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
import { createClient } from "@/lib/supabase/server";
import { fetchAllActiveTransactions } from "@/lib/queries";
import {
  computeAccountBalances,
  computeBudgetsProgress,
  computeCategorySpending,
  computeLast6MonthsTrend,
  computeMonthlySummary,
  getMonthKey,
} from "@/lib/finance";
import { argbIntToHex, formatCurrency, formatDateTimeVi } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { OverviewCharts } from "@/components/OverviewCharts";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [accountsRes, categoriesRes, budgetsRes, transactions] = await Promise.all([
    supabase
      .from("accounts")
      .select("*")
      .is("deleted_at", null)
      .order("order_num", { ascending: true }),
    supabase
      .from("categories")
      .select("*")
      .is("deleted_at", null)
      .order("order_num", { ascending: true }),
    supabase
      .from("budgets")
      .select("*")
      .is("deleted_at", null)
      .order("order_id", { ascending: true }),
    fetchAllActiveTransactions(supabase),
  ]);

  const accounts = accountsRes.data ?? [];
  const categories = categoriesRes.data ?? [];
  const budgets = budgetsRes.data ?? [];

  const accountsWithBalance = computeAccountBalances(accounts, transactions);
  const availableBalance = accountsWithBalance
    .filter((a) => a.include_in_balance)
    .reduce((sum, a) => sum + a.balance, 0);
  const savingBalance = accountsWithBalance
    .filter((a) => !a.include_in_balance)
    .reduce((sum, a) => sum + a.balance, 0);
  const totalNetWorth = availableBalance + savingBalance;

  const now = new Date();
  const currentMonthKey = getMonthKey(now);
  const latestDatedTx = transactions.find((t) => t.date_time !== null);
  const referenceDate =
    transactions.some(
      (t) => t.date_time && getMonthKey(new Date(t.date_time)) === currentMonthKey
    ) || !latestDatedTx?.date_time
      ? now
      : new Date(latestDatedTx.date_time);

  const activeMonthKey = getMonthKey(referenceDate);
  const activeMonthLabel = `Tháng ${referenceDate.getMonth() + 1}/${referenceDate.getFullYear()}`;

  const monthly = computeMonthlySummary(transactions, activeMonthKey);
  const trend6m = computeLast6MonthsTrend(transactions, referenceDate);
  const categorySpending = computeCategorySpending(
    transactions,
    categories,
    activeMonthKey,
    argbIntToHex
  );
  const budgetsProgress = computeBudgetsProgress(
    budgets,
    transactions,
    activeMonthKey
  );

  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const recentTransactions = transactions
    .filter((t) => t.date_time !== null)
    .slice(0, 15);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <AppHeader
        userEmail={user.email ?? ""}
        subtitle={`${activeMonthLabel} • ${transactions.length.toLocaleString("vi-VN")} giao dịch`}
      />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Số dư khả dụng</span>
              <Wallet className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold tracking-tight tabular-nums text-white">
              {formatCurrency(availableBalance)}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Tổng tài sản:{" "}
              <span className="text-slate-200 font-medium">
                {formatCurrency(totalNetWorth)}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Tiết kiệm & Tích lũy</span>
              <PiggyBank className="h-4 w-4 text-sky-400" />
            </div>
            <div className="text-2xl font-bold tracking-tight tabular-nums text-sky-300">
              {formatCurrency(savingBalance)}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {accountsWithBalance.filter((a) => !a.include_in_balance).length} ví tiết kiệm
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Thu nhập ({activeMonthLabel})</span>
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold tracking-tight tabular-nums text-emerald-400">
              +{formatCurrency(monthly.income)}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Tỷ lệ tiết kiệm:{" "}
              <span className="text-slate-200 font-medium">
                {monthly.savingsRate}%
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Chi tiêu ({activeMonthLabel})</span>
              <TrendingDown className="h-4 w-4 text-rose-400" />
            </div>
            <div className="text-2xl font-bold tracking-tight tabular-nums text-rose-400">
              -{formatCurrency(monthly.expense)}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Dòng tiền ròng:{" "}
              <span
                className={
                  monthly.net >= 0
                    ? "text-emerald-400 font-medium"
                    : "text-rose-400 font-medium"
                }
              >
                {monthly.net >= 0 ? "+" : ""}
                {formatCurrency(monthly.net)}
              </span>
            </p>
          </div>
        </section>

        {/* Accounts & Budgets */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h2 className="text-base font-semibold text-slate-100 mb-4">
              Danh sách Tài khoản ({accountsWithBalance.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {accountsWithBalance.map((acc) => {
                const hex = argbIntToHex(acc.color);
                return (
                  <div
                    key={acc.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="flex items-center gap-2 text-sm font-medium text-slate-200 truncate">
                        <span
                          className="h-3 w-3 rounded-full shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                        <span className="truncate">{acc.name}</span>
                      </span>
                      {!acc.include_in_balance && (
                        <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                          Saving
                        </span>
                      )}
                    </div>
                    <div className="text-lg font-semibold tabular-nums text-white">
                      {formatCurrency(acc.balance, acc.currency)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-100">Ngân sách</h2>
              <Target className="h-4 w-4 text-amber-400" />
            </div>
            {budgetsProgress.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có ngân sách nào.</p>
            ) : (
              <div className="space-y-4">
                {budgetsProgress.map(({ budget, spent, percent }) => {
                  const over = percent > 100;
                  return (
                    <div key={budget.id} className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-200">{budget.name}</span>
                        <span
                          className={
                            over ? "text-rose-400 font-semibold" : "text-slate-300"
                          }
                        >
                          {percent}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            over ? "bg-rose-500" : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.min(100, percent)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                        <span>Đã chi: {formatCurrency(spent)}</span>
                        <span>Hạn mức: {formatCurrency(Number(budget.amount))}</span>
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
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-100">
              Giao dịch gần đây (15 mới nhất)
            </h2>
            <Link
              href="/transactions"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Xem tất cả & Thêm giao dịch
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs text-slate-400">
                  <th className="pb-3 font-medium">Thời gian</th>
                  <th className="pb-3 font-medium">Nội dung</th>
                  <th className="pb-3 font-medium">Danh mục</th>
                  <th className="pb-3 font-medium">Tài khoản</th>
                  <th className="pb-3 font-medium text-right">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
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
                    <tr key={tx.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 pr-4 text-xs text-slate-400 whitespace-nowrap">
                        {formatDateTimeVi(tx.date_time)}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          {tx.type === "INCOME" && (
                            <ArrowDownRight className="h-4 w-4 text-emerald-400 shrink-0" />
                          )}
                          {tx.type === "EXPENSE" && (
                            <ArrowUpRight className="h-4 w-4 text-rose-400 shrink-0" />
                          )}
                          {tx.type === "TRANSFER" && (
                            <ArrowLeftRight className="h-4 w-4 text-sky-400 shrink-0" />
                          )}
                          <span className="font-medium text-slate-200">
                            {tx.title || cat?.name || tx.type}
                          </span>
                        </div>
                        {tx.description && (
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {tx.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {cat ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/70 bg-slate-950 px-2.5 py-0.5 text-xs text-slate-300">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: argbIntToHex(cat.color) }}
                            />
                            {cat.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-300 whitespace-nowrap">
                        {tx.type === "TRANSFER"
                          ? `${acc?.name ?? "?"} → ${toAcc?.name ?? "?"}`
                          : acc?.name ?? "?"}
                      </td>
                      <td
                        className={`py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === "INCOME"
                            ? "text-emerald-400"
                            : tx.type === "EXPENSE"
                              ? "text-rose-400"
                              : "text-sky-300"
                        }`}
                      >
                        {tx.type === "INCOME"
                          ? "+"
                          : tx.type === "EXPENSE"
                            ? "-"
                            : ""}
                        {formatCurrency(amt, acc?.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
