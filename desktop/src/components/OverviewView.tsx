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
import { useI18n } from "@/lib/i18n";
import { OverviewCharts } from "@/components/OverviewCharts";
import { IvyColorBadge, IvyIcon } from "@/components/IvyIcon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  const { lang, t } = useI18n();
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const recentTransactions = transactions
    .filter((t) => t.date_time !== null)
    .slice(0, 15);

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-200">
      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-primary/30 bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-md">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-primary-foreground/80 text-xs mb-2">
              <span>{t("overview.availableBalance")}</span>
              <Wallet className="size-4 text-primary-foreground" />
            </div>
            <div className="font-mono text-2xl font-bold tracking-tight tabular-nums">
              {formatDisplayAmount(
                availableBalance,
                defaultCurrency,
                hideBalance,
                lang
              )}
            </div>
            <p className="text-xs text-primary-foreground/80 mt-1.5">
              {t("overview.totalNetWorth")}{" "}
              <span className="font-mono text-primary-foreground font-semibold tabular-nums">
                {formatDisplayAmount(
                  totalNetWorth,
                  defaultCurrency,
                  hideBalance,
                  lang
                )}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-muted-foreground text-xs mb-2">
              <span>{t("overview.savingsTitle")}</span>
              <PiggyBank className="size-4 text-saving" />
            </div>
            <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-saving">
              {formatDisplayAmount(
                savingBalance,
                defaultCurrency,
                hideBalance,
                lang
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {t("overview.savingAccountsCount", {
                count: accountsWithBalance.filter((a) => !a.include_in_balance)
                  .length,
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-muted-foreground text-xs mb-2">
              <span>
                {t("overview.incomeTitle", { period: activeMonthLabel })}
              </span>
              <TrendingUp className="size-4 text-income" />
            </div>
            <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-income">
              {hideBalance || hideIncome
                ? HIDDEN_AMOUNT_MASK
                : `+${formatDisplayAmount(
                    monthly.income,
                    defaultCurrency,
                    false,
                    lang
                  )}`}
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {t("overview.savingsRate")}{" "}
              <span className="font-mono text-foreground font-semibold tabular-nums">
                {hideIncome ? HIDDEN_AMOUNT_MASK : `${monthly.savingsRate}%`}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-muted-foreground text-xs mb-2">
              <span>
                {t("overview.expenseTitle", { period: activeMonthLabel })}
              </span>
              <TrendingDown className="size-4 text-expense" />
            </div>
            <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-expense">
              {hideBalance
                ? HIDDEN_AMOUNT_MASK
                : `-${formatDisplayAmount(
                    monthly.expense,
                    defaultCurrency,
                    false,
                    lang
                  )}`}
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {t("overview.netCashFlow")}{" "}
              <span
                className={cn(
                  "font-mono font-semibold tabular-nums",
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
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Accounts (Ivy-styled dynamic ARGB cards) & Budgets */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-4">
            <CardTitle>
              {t("overview.accountsHeader", {
                count: accountsWithBalance.length,
              })}
            </CardTitle>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {accountsWithBalance.map((acc) => {
                  const hex = argbIntToHex(acc.color);
                  const fg = getContrastColor(hex);
                  return (
                    <div
                      key={acc.id}
                      className="rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs transition-transform duration-150 hover:-translate-y-0.5"
                      style={{
                        backgroundColor: hex,
                        color: fg,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="size-8 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor:
                                fg === "#FAFAFC"
                                  ? "rgba(255,255,255,0.18)"
                                  : "rgba(9,9,10,0.12)",
                            }}
                          >
                            <IvyIcon
                              name={acc.icon}
                              className="size-5"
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
                            {t("overview.savingBadge")}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-lg font-extrabold tabular-nums">
                        {formatDisplayAmount(
                          acc.balance,
                          acc.currency || defaultCurrency,
                          hideBalance,
                          lang
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-4">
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
                  return (
                    <div key={budget.id} className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-foreground truncate pr-2">
                          {budget.name}
                        </span>
                        <span
                          className={cn(
                            "font-mono font-bold tabular-nums shrink-0",
                            over ? "text-expense" : "text-income"
                          )}
                        >
                          {percent}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-secondary overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-300",
                            over ? "bg-expense" : "bg-income"
                          )}
                          style={{
                            width: `${Math.min(100, percent)}%`,
                          }}
                        />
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
      </section>

      {/* Charts */}
      <OverviewCharts
        monthlyTrend={trend6m}
        categorySpending={categorySpending}
        monthLabel={activeMonthLabel}
      />

      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-4 pb-4">
          <CardTitle>{t("overview.recentTxTitle")}</CardTitle>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={onNavigateTransactions}
            className="h-auto p-0 text-xs"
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
                  <TableHead className="pl-0">{t("overview.colTime")}</TableHead>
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
                          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary pl-1 pr-2.5 py-0.5 text-xs font-medium text-foreground">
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
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {tx.type === "TRANSFER"
                          ? `${acc?.name ?? "?"} → ${toAcc?.name ?? "?"}`
                          : acc?.name ?? "?"}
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
  );
}
