import { useMemo } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";
import {
  computeAccountBalances,
  computeMonthlySummary,
  getFinancialPeriodKey,
  isValidAndroidTransaction,
  type AccountRow,
  type CategoryRow,
  type TransactionRow,
} from "@/lib/finance";
import {
  argbIntToHex,
  formatCurrency,
  getContrastColor,
  HIDDEN_AMOUNT_MASK,
} from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSettings, type WidgetLayoutMode } from "@/lib/settings";
import { IvyIcon } from "@/components/IvyIcon";
import { cn } from "@/lib/utils";

interface WidgetInfoPanelProps {
  layout: Exclude<WidgetLayoutMode, "compact">;
  accounts: AccountRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
}

export function WidgetInfoPanel({
  layout,
  accounts,
  categories,
  transactions,
}: WidgetInfoPanelProps) {
  const { settings } = useSettings();
  const { lang, locale, t } = useI18n();

  const summary = useMemo(() => {
    const activeAccountIds = new Set(accounts.map((a) => a.id));
    const validTransactions = transactions.filter((tx) =>
      isValidAndroidTransaction(tx, activeAccountIds)
    );
    const accountsWithBalance = computeAccountBalances(
      accounts,
      validTransactions
    );
    const availableBalance = accountsWithBalance
      .filter((a) => a.include_in_balance)
      .reduce((sum, a) => sum + a.balance, 0);

    const periodKey = getFinancialPeriodKey(
      new Date(),
      settings.startDayOfMonth
    );
    const monthly = computeMonthlySummary(validTransactions, periodKey, {
      startDayOfMonth: settings.startDayOfMonth,
      treatTransfersAsIncomeExpense: settings.treatTransfersAsIncomeExpense,
    });

    const recent = validTransactions.slice(0, 4);

    return {
      availableBalance,
      monthly,
      recent,
    };
  }, [
    accounts,
    transactions,
    settings.startDayOfMonth,
    settings.treatTransfersAsIncomeExpense,
  ]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, CategoryRow>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const accountMap = useMemo(() => {
    const map = new Map<string, AccountRow>();
    for (const a of accounts) map.set(a.id, a);
    return map;
  }, [accounts]);

  const currency = settings.defaultCurrency;
  const maskedBalance = settings.hideBalance
    ? HIDDEN_AMOUNT_MASK
    : formatCurrency(summary.availableBalance, currency, lang);
  const maskedIncome =
    settings.hideBalance || settings.hideIncome
      ? HIDDEN_AMOUNT_MASK
      : formatCurrency(summary.monthly.income, currency, lang);
  const maskedExpense = settings.hideBalance
    ? HIDDEN_AMOUNT_MASK
    : formatCurrency(summary.monthly.expense, currency, lang);

  return (
    <div className="flex flex-col gap-2 border-t border-border/70 px-2.5 pt-2 pb-2.5">
      {/* Balance + Current Period Flow */}
      <div className="rounded-xl border border-border/70 bg-muted/35 px-2.5 py-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t("widget.availableBalance")}
          </span>
          <span className="font-mono text-sm font-bold tabular-nums text-foreground">
            {maskedBalance}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex min-w-0 items-center gap-1 font-mono font-semibold tabular-nums text-income">
            <ArrowDownLeft className="size-3 shrink-0" />
            <span className="truncate">{maskedIncome}</span>
          </span>
          <span className="inline-flex min-w-0 items-center gap-1 font-mono font-semibold tabular-nums text-expense">
            <ArrowUpRight className="size-3 shrink-0" />
            <span className="truncate">{maskedExpense}</span>
          </span>
        </div>
      </div>

      {/* Recent Transactions List (only in "recent" layout) */}
      {layout === "recent" && (
        <div className="flex flex-col gap-1">
          <span className="px-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/80">
            {t("widget.recentTitle")}
          </span>

          {summary.recent.length === 0 ? (
            <p className="rounded-lg bg-muted/30 px-2.5 py-2 text-center text-[11px] text-muted-foreground">
              {t("widget.recentEmpty")}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {summary.recent.map((tx) => {
                const cat = tx.category_id
                  ? categoryMap.get(tx.category_id)
                  : undefined;
                const acc = accountMap.get(tx.account_id);
                const txCurrency = acc?.currency ?? currency;
                const badgeHex = argbIntToHex(cat?.color ?? acc?.color);
                const badgeFg = getContrastColor(badgeHex);
                const label =
                  tx.title?.trim() ||
                  cat?.name ||
                  (tx.type === "TRANSFER"
                    ? t("tx.typeTransfer")
                    : tx.type === "INCOME"
                      ? t("tx.typeIncome")
                      : t("tx.typeExpense"));

                const dateLabel = tx.date_time
                  ? new Date(tx.date_time).toLocaleDateString(locale, {
                      day: "2-digit",
                      month: "2-digit",
                    })
                  : "";

                const isExpense = tx.type === "EXPENSE";
                const isIncome = tx.type === "INCOME";
                const amountPrefix = isExpense ? "−" : isIncome ? "+" : "";
                const amountText = settings.hideBalance
                  ? HIDDEN_AMOUNT_MASK
                  : `${amountPrefix}${formatCurrency(tx.amount, txCurrency, lang)}`;

                return (
                  <div
                    key={tx.id}
                    className="flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-muted/50"
                  >
                    <span
                      style={{
                        backgroundColor: badgeHex,
                        color: badgeFg,
                      }}
                      className="flex size-6 shrink-0 items-center justify-center rounded-full"
                    >
                      {tx.type === "TRANSFER" ? (
                        <ArrowLeftRight className="size-3" />
                      ) : (
                        <IvyIcon
                          name={cat?.icon ?? acc?.icon}
                          className="size-3.5"
                        />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-foreground">
                        {label}
                      </div>
                      <div className="truncate text-[10px] text-muted-foreground">
                        {acc?.name ?? ""}
                        {acc?.name && dateLabel ? " · " : ""}
                        {dateLabel}
                      </div>
                    </div>

                    <span
                      className={cn(
                        "shrink-0 font-mono text-[11px] font-semibold tabular-nums",
                        isExpense
                          ? "text-expense"
                          : isIncome
                            ? "text-income"
                            : "text-transfer"
                      )}
                    >
                      {amountText}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
