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
  ReceiptText,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Plus,
} from "lucide-react";
import { ResponsiveContainer, AreaChart, Area } from "recharts";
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
import { useI18n } from "@/lib/i18n";
import {
  CategoryDonutCard,
  TrendChartCard,
} from "@/components/OverviewCharts";
import { IvyColorBadge, IvyIcon } from "@/components/IvyIcon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/layout/EmptyState";
import { cn } from "@/lib/utils";

export interface OverviewTxFilter {
  accountId?: string;
  categoryId?: string;
  monthKey?: string;
}

interface Props {
  accounts: AccountRow[];
  accountsWithBalance: AccountWithBalance[];
  categories: CategoryRow[];
  periodTransactions: TransactionRow[];
  availableBalance: number;
  savingBalance: number;
  totalNetWorth: number;
  activePeriodKey: string;
  activeMonthLabel: string;
  isCurrentPeriod: boolean;
  monthly: {
    income: number;
    expense: number;
    net: number;
    savingsRate: number;
    count: number;
  };
  incomeDeltaPercent: number | null;
  expenseDeltaPercent: number | null;
  periodPacePercent: number | null;
  accountPeriodFlows: Record<string, { income: number; expense: number }>;
  trend6m: MonthlyPoint[];
  categorySpending: CategorySpendPoint[];
  budgetsProgress: BudgetProgress[];
  onShiftPeriod: (deltaMonths: number) => void;
  onSelectPeriodKey: (key: string) => void;
  onResetToCurrentPeriod: () => void;
  onNavigateTransactions: (filter?: OverviewTxFilter) => void;
  onEditTransaction: (tx: TransactionRow) => void;
  onQuickAdd: () => void;
}

export function OverviewView({
  accounts,
  accountsWithBalance,
  categories,
  periodTransactions,
  availableBalance,
  savingBalance,
  totalNetWorth,
  activePeriodKey,
  activeMonthLabel,
  isCurrentPeriod,
  monthly,
  incomeDeltaPercent,
  expenseDeltaPercent,
  periodPacePercent,
  accountPeriodFlows,
  trend6m,
  categorySpending,
  budgetsProgress,
  onShiftPeriod,
  onSelectPeriodKey,
  onResetToCurrentPeriod,
  onNavigateTransactions,
  onEditTransaction,
  onQuickAdd,
}: Props) {
  const {
    settings: { defaultCurrency, hideBalance, hideIncome },
  } = useSettings();
  const { lang, t } = useI18n();
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const recentTransactions = periodTransactions
    .filter((tx) => tx.date_time !== null)
    .slice(0, 15);
  const savingAccountsCount = accountsWithBalance.filter(
    (a) => !a.include_in_balance
  ).length;

  const totalCashflow = monthly.income + monthly.expense;
  const incomeRatioPercent =
    totalCashflow > 0 ? Math.round((monthly.income / totalCashflow) * 100) : 50;
  const expenseRatioPercent = totalCashflow > 0 ? 100 - incomeRatioPercent : 50;

  return (
    <div className="space-y-5 @md/main:space-y-6 animate-in fade-in-0 duration-200">
      {/* Row 1: Asymmetric Bento Hero Grid (7 cols Hero + 5 cols Cashflow Pulse) */}
      <section className="grid grid-cols-1 @4xl/main:grid-cols-12 gap-4 @md/main:gap-5">
        {/* Hero Balance Card — Ivy Fintech Bold */}
        <div className="@4xl/main:col-span-7 ivy-hero-surface relative overflow-hidden rounded-3xl p-4 @sm/main:p-5 @2xl/main:p-6 text-primary-foreground flex flex-col justify-between gap-4 @md/main:gap-6 min-w-0">
          {/* Top row: Label + Interactive Period Switcher */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary-foreground/85">
              <span className="flex size-7 items-center justify-center rounded-xl bg-white/15 border border-white/15">
                <Wallet className="size-3.5" />
              </span>
              <span>{t("overview.availableBalance")}</span>
            </div>

            <div className="flex items-center gap-2">
              {!isCurrentPeriod && (
                <button
                  type="button"
                  onClick={onResetToCurrentPeriod}
                  className="rounded-full bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1 text-[11px] font-semibold text-primary-foreground transition-colors cursor-pointer"
                >
                  {t("overview.backToCurrent")}
                </button>
              )}

              <div className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/20 px-1 py-1 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => onShiftPeriod(-1)}
                  aria-label={t("overview.prevPeriod")}
                  title={t("overview.prevPeriod")}
                  className="flex size-6 items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                <span className="inline-flex items-center gap-1.5 px-2 text-xs font-bold whitespace-nowrap">
                  <Calendar className="size-3.5 opacity-85" />
                  {activeMonthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => onShiftPeriod(1)}
                  aria-label={t("overview.nextPeriod")}
                  title={t("overview.nextPeriod")}
                  className="flex size-6 items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Middle row: Prominent Available Balance */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 @sm/main:gap-4">
            <div className="font-mono text-2xl @sm/main:text-3xl @2xl/main:text-4xl font-extrabold tracking-tight tabular-nums break-words">
              {formatDisplayAmount(
                availableBalance,
                defaultCurrency,
                hideBalance,
                lang
              )}
            </div>

            <button
              type="button"
              onClick={onQuickAdd}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/18 hover:bg-white/28 border border-white/25 px-3.5 py-1.5 text-xs font-bold text-primary-foreground transition-colors cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>{t("shell.addTransaction")}</span>
            </button>
          </div>

          {/* Bottom row: Net Worth / Savings pills + 6m Sparkline */}
          <div className="relative z-10 flex flex-col @xl/main:flex-row @xl/main:items-end justify-between gap-4">
            <div className="grid grid-cols-1 @sm/main:grid-cols-2 @2xl/main:flex @2xl/main:flex-wrap gap-2.5">
              <div className="rounded-2xl bg-white/12 border border-white/15 px-3.5 py-2 backdrop-blur-xs min-w-0">
                <div className="text-[11px] text-primary-foreground/75 truncate">
                  {t("overview.totalNetWorth")}
                </div>
                <div className="font-mono text-sm font-bold tabular-nums mt-0.5 truncate">
                  {formatDisplayAmount(
                    totalNetWorth,
                    defaultCurrency,
                    hideBalance,
                    lang
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-white/12 border border-white/15 px-3.5 py-2 backdrop-blur-xs min-w-0">
                <div className="flex items-center gap-1 text-[11px] text-primary-foreground/75 truncate">
                  <PiggyBank className="size-3 shrink-0" />
                  <span className="truncate">
                    {t("overview.savingsTitle")} ({savingAccountsCount})
                  </span>
                </div>
                <div className="font-mono text-sm font-bold tabular-nums mt-0.5 truncate">
                  {formatDisplayAmount(
                    savingBalance,
                    defaultCurrency,
                    hideBalance,
                    lang
                  )}
                </div>
              </div>
            </div>

            {!hideBalance && !hideIncome && trend6m.length > 1 && (
              <div className="hidden @xl/main:flex flex-col items-end shrink-0">
                <div className="h-14 w-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={trend6m}
                      margin={{ top: 4, right: 2, left: 2, bottom: 2 }}
                    >
                      <defs>
                        <linearGradient
                          id="ivyHeroSparkGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="var(--primary-foreground)"
                            stopOpacity={0.38}
                          />
                          <stop
                            offset="100%"
                            stopColor="var(--primary-foreground)"
                            stopOpacity={0.02}
                          />
                        </linearGradient>
                      </defs>
                      <Area
                        type="monotone"
                        dataKey="net"
                        stroke="var(--primary-foreground)"
                        strokeWidth={2}
                        fill="url(#ivyHeroSparkGrad)"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <span className="text-[10px] font-medium text-primary-foreground/70">
                  {t("charts.netTrend")}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Cashflow Pulse Bento (5 cols) */}
        <div className="@4xl/main:col-span-5 flex flex-col gap-3.5 @md/main:gap-4 min-w-0">
          <div className="grid grid-cols-1 @md/main:grid-cols-2 gap-3.5 @md/main:gap-4 flex-1">
            {/* Income Card */}
            <Card className="ivy-card-elevated rounded-2xl flex flex-col justify-between min-w-0">
              <CardContent className="p-4 @2xl/main:p-5 flex flex-col justify-between h-full gap-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground truncate">
                    {t("charts.income")}
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-xl bg-income/12 text-income shrink-0">
                    <TrendingUp className="size-4" />
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="font-mono text-lg @sm/main:text-xl @2xl/main:text-2xl font-bold tracking-tight tabular-nums text-income break-words">
                    {hideBalance || hideIncome
                      ? HIDDEN_AMOUNT_MASK
                      : `+${formatDisplayAmount(
                          monthly.income,
                          defaultCurrency,
                          false,
                          lang
                        )}`}
                  </div>
                  {incomeDeltaPercent !== null && !hideBalance && !hideIncome ? (
                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold font-mono text-foreground max-w-full">
                      <span
                        className={
                          incomeDeltaPercent >= 0
                            ? "text-income"
                            : "text-expense"
                        }
                      >
                        {incomeDeltaPercent >= 0 ? "+" : ""}
                        {incomeDeltaPercent}%
                      </span>
                      <span className="font-sans text-muted-foreground">
                        {t("overview.vsPrevPeriod")}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-muted-foreground truncate">
                      {activeMonthLabel}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Expense Card */}
            <Card className="ivy-card-elevated rounded-2xl flex flex-col justify-between min-w-0">
              <CardContent className="p-4 @2xl/main:p-5 flex flex-col justify-between h-full gap-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground truncate">
                    {t("charts.expense")}
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-xl bg-expense/12 text-expense shrink-0">
                    <TrendingDown className="size-4" />
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="font-mono text-lg @sm/main:text-xl @2xl/main:text-2xl font-bold tracking-tight tabular-nums text-expense break-words">
                    {hideBalance
                      ? HIDDEN_AMOUNT_MASK
                      : `-${formatDisplayAmount(
                          monthly.expense,
                          defaultCurrency,
                          false,
                          lang
                        )}`}
                  </div>
                  {expenseDeltaPercent !== null && !hideBalance ? (
                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold font-mono text-foreground max-w-full">
                      <span
                        className={
                          expenseDeltaPercent <= 0
                            ? "text-income"
                            : "text-expense"
                        }
                      >
                        {expenseDeltaPercent >= 0 ? "+" : ""}
                        {expenseDeltaPercent}%
                      </span>
                      <span className="font-sans text-muted-foreground">
                        {t("overview.vsPrevPeriod")}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-muted-foreground truncate">
                      {activeMonthLabel}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Cashflow Ratio Card */}
          <Card className="ivy-card-elevated rounded-2xl">
            <CardContent className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground font-medium">
                  {t("overview.netCashFlow")}{" "}
                  <span
                    className={cn(
                      "font-mono font-bold tabular-nums",
                      monthly.net >= 0 ? "text-income" : "text-expense"
                    )}
                  >
                    {hideBalance || hideIncome
                      ? HIDDEN_AMOUNT_MASK
                      : `${monthly.net >= 0 ? "+" : ""}${formatDisplayAmount(
                          monthly.net,
                          defaultCurrency,
                          false,
                          lang
                        )}`}
                  </span>
                </span>
                <Badge
                  variant={monthly.savingsRate >= 0 ? "income" : "destructive"}
                  className="font-mono tabular-nums"
                >
                  {hideIncome ? HIDDEN_AMOUNT_MASK : `${monthly.savingsRate}%`}
                </Badge>
              </div>

              <div
                aria-label={t("overview.cashflowRatio")}
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary gap-0.5"
              >
                {hideBalance || hideIncome || totalCashflow === 0 ? (
                  <div className="h-full w-full bg-muted-foreground/20" />
                ) : (
                  <>
                    <div
                      className="h-full rounded-l-full bg-income transition-all duration-300"
                      style={{ width: `${incomeRatioPercent}%` }}
                    />
                    <div
                      className="h-full rounded-r-full bg-expense transition-all duration-300"
                      style={{ width: `${expenseRatioPercent}%` }}
                    />
                  </>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {t("overview.cashflowRatio")}{" "}
                  {!hideBalance && !hideIncome && totalCashflow > 0 && (
                    <span className="font-mono text-foreground">
                      {incomeRatioPercent}% / {expenseRatioPercent}%
                    </span>
                  )}
                </span>
                <span>
                  {t("common.transactionsCount", { count: monthly.count })}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Row 2: Copilot-Style Desktop Split-Pane (8 cols main + 4 cols rail) */}
      <section className="grid grid-cols-1 @4xl/main:grid-cols-12 gap-5 @md/main:gap-6 items-start">
        {/* Main Column (8 cols) */}
        <div className="@4xl/main:col-span-8 space-y-5 @md/main:space-y-6 min-w-0">
          <TrendChartCard
            monthlyTrend={trend6m}
            selectedMonthKey={activePeriodKey}
            onSelectMonthKey={onSelectPeriodKey}
          />

          {/* Recent / Period Transactions */}
          <Card className="ivy-card-elevated">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-4 pb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <CardTitle className="truncate">
                  {t("overview.periodTxTitle", { period: activeMonthLabel })}
                </CardTitle>
                <Badge variant="secondary" className="font-mono shrink-0">
                  {periodTransactions.length}
                </Badge>
              </div>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() =>
                  onNavigateTransactions({ monthKey: activePeriodKey })
                }
                className="h-auto p-0 text-xs shrink-0"
              >
                {t("overview.viewAllTx")}
                <ArrowRight className="size-3.5" />
              </Button>
            </CardHeader>

            <CardContent>
              {recentTransactions.length === 0 ? (
                <EmptyState
                  icon={ReceiptText}
                  title={t("overview.noTxTitle")}
                  description={t("overview.noTxDesc")}
                  className="py-10"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-0">
                        {t("overview.colTime")}
                      </TableHead>
                      <TableHead>{t("overview.colContent")}</TableHead>
                      <TableHead>{t("overview.colCategory")}</TableHead>
                      <TableHead>{t("overview.colAccount")}</TableHead>
                      <TableHead className="pr-0 text-right">
                        {t("overview.colAmount")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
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
                        <TableRow
                          key={tx.id}
                          onClick={() => onEditTransaction(tx)}
                          className="cursor-pointer"
                        >
                          <TableCell className="pl-0 text-xs text-muted-foreground whitespace-nowrap">
                            {formatDateTimeVi(tx.date_time, lang)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {tx.type === "INCOME" && (
                                <ArrowDownRight className="size-4 text-income shrink-0" />
                              )}
                              {tx.type === "EXPENSE" && (
                                <ArrowUpRight className="size-4 text-expense shrink-0" />
                              )}
                              {tx.type === "TRANSFER" && (
                                <ArrowLeftRight className="size-4 text-transfer shrink-0" />
                              )}
                              <span className="font-semibold text-foreground">
                                {tx.title || cat?.name || tx.type}
                              </span>
                            </div>
                            {tx.description && (
                              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                                {tx.description}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            {cat ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary pl-1 pr-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
                                <IvyColorBadge
                                  colorHex={argbIntToHex(cat.color)}
                                  icon={cat.icon}
                                  size="sm"
                                  fallback="category"
                                />
                                {cat.name}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {t("common.none")}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {tx.type === "TRANSFER" ? (
                              <div className="inline-flex items-center gap-1.5">
                                {acc ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary pl-1 pr-2.5 py-0.5 text-xs font-medium text-foreground">
                                    <IvyColorBadge
                                      colorHex={argbIntToHex(acc.color)}
                                      icon={acc.icon}
                                      size="sm"
                                      fallback="account"
                                    />
                                    {acc.name}
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    ?
                                  </span>
                                )}
                                <ArrowRight className="size-3 text-muted-foreground shrink-0" />
                                {toAcc ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary pl-1 pr-2.5 py-0.5 text-xs font-medium text-foreground">
                                    <IvyColorBadge
                                      colorHex={argbIntToHex(toAcc.color)}
                                      icon={toAcc.icon}
                                      size="sm"
                                      fallback="account"
                                    />
                                    {toAcc.name}
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    ?
                                  </span>
                                )}
                              </div>
                            ) : acc ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary pl-1 pr-2.5 py-0.5 text-xs font-medium text-foreground">
                                <IvyColorBadge
                                  colorHex={argbIntToHex(acc.color)}
                                  icon={acc.icon}
                                  size="sm"
                                  fallback="account"
                                />
                                {acc.name}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                ?
                              </span>
                            )}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "pr-0 text-right font-mono font-bold tabular-nums whitespace-nowrap",
                              tx.type === "INCOME"
                                ? "text-income"
                                : tx.type === "EXPENSE"
                                  ? "text-expense"
                                  : "text-transfer"
                            )}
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
                                  false,
                                  lang
                                )}`}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Rail (4 cols) */}
        <div className="@4xl/main:col-span-4 space-y-5 @md/main:space-y-6 min-w-0">
          {/* Accounts Rail (Tactile 2-tone Ivy Cards) */}
          <Card className="ivy-card-elevated">
            <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
              <CardTitle>
                {t("overview.accountsHeader", {
                  count: accountsWithBalance.length,
                })}
              </CardTitle>
              <span className="text-[11px] text-muted-foreground">
                {t("overview.accountClickHint")}
              </span>
            </CardHeader>
            <CardContent>
              {accountsWithBalance.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title={t("overview.noAccountsTitle")}
                  description={t("overview.noAccountsDesc")}
                  className="py-8"
                />
              ) : (
                <div className="grid grid-cols-1 @md/main:grid-cols-2 @4xl/main:grid-cols-1 gap-3">
                  {accountsWithBalance.map((acc) => {
                    const hex = argbIntToHex(acc.color);
                    const fg = getContrastColor(hex);
                    const flow = accountPeriodFlows[acc.id];
                    const hasFlow =
                      flow && (flow.income > 0 || flow.expense > 0);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() =>
                          onNavigateTransactions({ accountId: acc.id })
                        }
                        className="group w-full overflow-hidden rounded-2xl border border-border bg-card text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 min-w-0"
                          style={{ backgroundColor: hex, color: fg }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="flex size-7 items-center justify-center rounded-lg shrink-0"
                              style={{
                                backgroundColor:
                                  "color-mix(in srgb, currentColor 16%, transparent)",
                              }}
                            >
                              <IvyIcon
                                name={acc.icon}
                                className="size-4"
                                fallback="account"
                              />
                            </span>
                            <span className="text-sm font-bold truncate">
                              {acc.name}
                            </span>
                            {!acc.include_in_balance && (
                              <span
                                className="rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0"
                                style={{
                                  backgroundColor:
                                    "color-mix(in srgb, currentColor 18%, transparent)",
                                }}
                              >
                                {t("overview.savingBadge")}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs @sm/main:text-sm font-extrabold tabular-nums shrink-0">
                            {formatDisplayAmount(
                              acc.balance,
                              acc.currency || defaultCurrency,
                              hideBalance,
                              lang
                            )}
                          </span>
                        </div>

                        {hasFlow && !hideBalance && (
                          <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 text-[11px] font-mono tabular-nums bg-card">
                            <span className="text-income font-semibold">
                              {!hideIncome && flow.income > 0
                                ? `+${formatDisplayAmount(
                                    flow.income,
                                    acc.currency || defaultCurrency,
                                    false,
                                    lang
                                  )}`
                                : ""}
                            </span>
                            <span className="text-expense font-semibold">
                              {flow.expense > 0
                                ? `-${formatDisplayAmount(
                                    flow.expense,
                                    acc.currency || defaultCurrency,
                                    false,
                                    lang
                                  )}`
                                : ""}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Budgets Watchlist with Pace Marker */}
          <Card className="ivy-card-elevated">
            <CardHeader className="flex-row items-center justify-between pb-3">
              <CardTitle>{t("overview.budgetsTitle")}</CardTitle>
              <Target className="size-4 text-warning" />
            </CardHeader>
            <CardContent>
              {budgetsProgress.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title={t("overview.noBudgetsTitle")}
                  description={t("overview.noBudgetsDesc")}
                  className="py-8"
                />
              ) : (
                <div className="space-y-4">
                  {budgetsProgress.map(({ budget, spent, percent }) => {
                    const over = percent > 100;
                    const aheadOfPace =
                      !over &&
                      periodPacePercent !== null &&
                      percent > periodPacePercent + 15;
                    return (
                      <div key={budget.id} className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-foreground truncate pr-2">
                            {budget.name}
                          </span>
                          <span
                            className={cn(
                              "font-mono font-bold tabular-nums shrink-0",
                              over
                                ? "text-expense"
                                : aheadOfPace
                                  ? "text-warning"
                                  : "text-income"
                            )}
                          >
                            {percent}%
                          </span>
                        </div>
                        <div className="relative h-2.5 w-full rounded-full bg-secondary overflow-visible">
                          <div className="h-full w-full rounded-full overflow-hidden">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all duration-300",
                                over
                                  ? "bg-expense"
                                  : aheadOfPace
                                    ? "bg-warning"
                                    : "bg-income"
                              )}
                              style={{
                                width: `${Math.min(100, percent)}%`,
                              }}
                            />
                          </div>
                          {periodPacePercent !== null && (
                            <span
                              title={t("overview.budgetPaceTooltip", {
                                percent: periodPacePercent,
                              })}
                              className="pointer-events-auto absolute -top-0.5 h-3.5 w-0.5 rounded-full bg-foreground/75"
                              style={{
                                left: `${periodPacePercent}%`,
                              }}
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground font-mono tabular-nums">
                          <span>
                            {t("overview.spent")}{" "}
                            {formatDisplayAmount(
                              spent,
                              defaultCurrency,
                              hideBalance,
                              lang
                            )}
                          </span>
                          <span>
                            {t("overview.limit")}{" "}
                            {formatDisplayAmount(
                              Number(budget.amount),
                              defaultCurrency,
                              hideBalance,
                              lang
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Category Spending Donut */}
          <CategoryDonutCard
            categorySpending={categorySpending}
            monthLabel={activeMonthLabel}
            onSelectCategory={(catId) =>
              onNavigateTransactions({
                categoryId: catId === "uncategorized" ? "NONE" : catId,
                monthKey: activePeriodKey,
              })
            }
          />
        </div>
      </section>
    </div>
  );
}
