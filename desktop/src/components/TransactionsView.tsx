import { useMemo, useState } from "react";
import {
  Plus,
  Search,
  RotateCcw,
  ArrowDownRight,
  ArrowUpRight,
  ArrowLeftRight,
  Pencil,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
} from "lucide-react";
import type {
  AccountRow,
  CategoryRow,
  TagRow,
  TransactionRow,
} from "@/lib/finance";
import {
  formatFinancialPeriodLabel,
  getFinancialPeriodKey,
} from "@/lib/finance";
import {
  argbIntToHex,
  formatDateTimeVi,
  formatDisplayAmount,
  HIDDEN_AMOUNT_MASK,
} from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { useI18n } from "@/lib/i18n";
import { IvyColorBadge } from "@/components/IvyIcon";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  transactions: TransactionRow[];
  accounts: AccountRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  txTagsMap: Record<string, string[]>;
  onAddTransaction: () => void;
  onEditTransaction: (tx: TransactionRow) => void;
}

const PAGE_SIZE = 50;

export function TransactionsView({
  transactions,
  accounts,
  categories,
  tags,
  txTagsMap,
  onAddTransaction,
  onEditTransaction,
}: Props) {
  const {
    settings: {
      defaultCurrency,
      hideBalance,
      hideIncome,
      startDayOfMonth,
      treatTransfersAsIncomeExpense,
    },
  } = useSettings();
  const { lang, locale, t } = useI18n();
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [tagFilter, setTagFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (tx.date_time) {
        set.add(getFinancialPeriodKey(new Date(tx.date_time), startDayOfMonth));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, startDayOfMonth]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "ALL" && tx.type !== typeFilter) return false;
      if (monthFilter !== "ALL") {
        if (!tx.date_time) return false;
        if (
          getFinancialPeriodKey(new Date(tx.date_time), startDayOfMonth) !==
          monthFilter
        ) {
          return false;
        }
      }
      if (accountFilter !== "ALL") {
        if (tx.account_id !== accountFilter && tx.to_account_id !== accountFilter)
          return false;
      }
      if (categoryFilter !== "ALL") {
        if (categoryFilter === "NONE") {
          if (tx.category_id !== null) return false;
        } else if (tx.category_id !== categoryFilter) {
          return false;
        }
      }
      if (tagFilter !== "ALL") {
        const assigned = txTagsMap[tx.id] ?? [];
        if (!assigned.includes(tagFilter)) return false;
      }
      if (q) {
        const titleMatch = tx.title?.toLowerCase().includes(q) ?? false;
        const descMatch = tx.description?.toLowerCase().includes(q) ?? false;
        const catMatch =
          (tx.category_id
            ? categoryMap.get(tx.category_id)?.name.toLowerCase().includes(q)
            : false) ?? false;
        if (!titleMatch && !descMatch && !catMatch) return false;
      }
      return true;
    });
  }, [
    transactions,
    search,
    monthFilter,
    typeFilter,
    accountFilter,
    categoryFilter,
    tagFilter,
    txTagsMap,
    categoryMap,
    startDayOfMonth,
  ]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (!tx.date_time) continue;
      const amt = Number(tx.amount) || 0;
      if (tx.type === "INCOME") income += amt;
      else if (tx.type === "EXPENSE") expense += amt;
      else if (treatTransfersAsIncomeExpense && tx.type === "TRANSFER") {
        expense += amt;
        income += tx.to_amount !== null ? Number(tx.to_amount) || 0 : amt;
      }
    }
    return { income, expense, net: income - expense };
  }, [filtered, treatTransfersAsIncomeExpense]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  function resetFilters() {
    setSearch("");
    setMonthFilter("ALL");
    setTypeFilter("ALL");
    setAccountFilter("ALL");
    setCategoryFilter("ALL");
    setTagFilter("ALL");
    setPage(1);
  }

  const hasActiveFilter =
    search !== "" ||
    monthFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    accountFilter !== "ALL" ||
    categoryFilter !== "ALL" ||
    tagFilter !== "ALL";

  return (
    <div className="space-y-5 animate-in fade-in-0 duration-200">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            {t("tx.header")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("tx.subtitlePrefix")}{" "}
            <kbd className="rounded-md bg-secondary border border-border px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
              N
            </kbd>{" "}
            {t("tx.subtitleSuffix")}
          </p>
        </div>

        <Button
          type="button"
          variant="income"
          onClick={onAddTransaction}
          className="shrink-0"
        >
          <Plus className="size-4" />
          {t("tx.addButton")}
        </Button>
      </div>

      {/* Filters Panel */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("tx.searchPlaceholder")}
                className="pl-9 text-xs"
              />
            </div>

            <Select
              value={monthFilter}
              onValueChange={(v) => {
                setMonthFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {startDayOfMonth > 1 ? t("tx.allPeriods") : t("tx.allMonths")}
                </SelectItem>
                {monthOptions.map((m) => (
                  <SelectItem key={m} value={m}>
                    {formatFinancialPeriodLabel(m, startDayOfMonth, lang)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={typeFilter}
              onValueChange={(v) => {
                setTypeFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("tx.allTypes")}</SelectItem>
                <SelectItem value="EXPENSE">{t("tx.typeExpense")}</SelectItem>
                <SelectItem value="INCOME">{t("tx.typeIncome")}</SelectItem>
                <SelectItem value="TRANSFER">{t("tx.typeTransfer")}</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={accountFilter}
              onValueChange={(v) => {
                setAccountFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("tx.allAccounts")}</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={categoryFilter}
              onValueChange={(v) => {
                setCategoryFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("tx.allCategories")}</SelectItem>
                <SelectItem value="NONE">{t("common.uncategorized")}</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Tag pills + Reset + Filtered Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-border">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground mr-1">
                {t("tx.tagLabel")}
              </span>
              <button
                type="button"
                onClick={() => {
                  setTagFilter("ALL");
                  setPage(1);
                }}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-colors cursor-pointer",
                  tagFilter === "ALL"
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                )}
              >
                {t("common.all")}
              </button>
              {tags.map((tItem) => (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => {
                    setTagFilter(tagFilter === tItem.id ? "ALL" : tItem.id);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-colors cursor-pointer",
                    tagFilter === tItem.id
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  #{tItem.name}
                </button>
              ))}

              {hasActiveFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="h-6 px-2 text-[11px] text-warning hover:text-warning"
                >
                  <RotateCcw className="size-3" />
                  {t("tx.clearFilters")}
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
              <span className="text-muted-foreground font-sans">
                {t("tx.matched")}{" "}
                <strong className="font-mono text-foreground">
                  {filtered.length.toLocaleString(locale)}
                </strong>
              </span>
              <span className="text-income font-semibold">
                {t("tx.summaryIncome")}{" "}
                {hideBalance || hideIncome
                  ? HIDDEN_AMOUNT_MASK
                  : `+${formatDisplayAmount(
                      summary.income,
                      defaultCurrency,
                      false,
                      lang
                    )}`}
              </span>
              <span className="text-expense font-semibold">
                {t("tx.summaryExpense")}{" "}
                {hideBalance
                  ? HIDDEN_AMOUNT_MASK
                  : `-${formatDisplayAmount(
                      summary.expense,
                      defaultCurrency,
                      false,
                      lang
                    )}`}
              </span>
              <span
                className={cn(
                  "font-bold",
                  summary.net >= 0 ? "text-income" : "text-expense"
                )}
              >
                {t("tx.summaryNet")}{" "}
                {hideBalance || hideIncome
                  ? HIDDEN_AMOUNT_MASK
                  : `${summary.net >= 0 ? "+" : ""}${formatDisplayAmount(
                      summary.net,
                      defaultCurrency,
                      false,
                      lang
                    )}`}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Transactions Table */}
      <Card className="overflow-hidden">
        {pageItems.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ReceiptText}
              title={
                hasActiveFilter
                  ? t("tx.emptyFilteredTitle")
                  : t("tx.emptyAllTitle")
              }
              description={
                hasActiveFilter
                  ? t("tx.emptyFilteredDesc")
                  : t("tx.emptyAllDesc")
              }
              action={
                hasActiveFilter ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetFilters}
                  >
                    <RotateCcw className="size-3.5" />
                    {t("tx.clearFilters")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="income"
                    size="sm"
                    onClick={onAddTransaction}
                  >
                    <Plus className="size-3.5" />
                    {t("tx.addFirstButton")}
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                <TableHead className="pl-4">{t("overview.colTime")}</TableHead>
                <TableHead>{t("overview.colContent")}</TableHead>
                <TableHead>{t("overview.colCategory")}</TableHead>
                <TableHead>{t("overview.colAccount")}</TableHead>
                <TableHead className="text-right">
                  {t("overview.colAmount")}
                </TableHead>
                <TableHead className="pr-4 text-right">
                  {t("tx.colActions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageItems.map((tx) => {
                const acc = accountMap.get(tx.account_id);
                const toAcc = tx.to_account_id
                  ? accountMap.get(tx.to_account_id)
                  : undefined;
                const cat = tx.category_id
                  ? categoryMap.get(tx.category_id)
                  : undefined;
                const txTags = (txTagsMap[tx.id] ?? [])
                  .map((tid) => tagMap.get(tid))
                  .filter((tagItem): tagItem is TagRow => Boolean(tagItem));
                const amt = Number(tx.amount) || 0;

                return (
                  <TableRow
                    key={tx.id}
                    onClick={() => onEditTransaction(tx)}
                    className="cursor-pointer"
                  >
                    <TableCell className="pl-4 text-xs text-muted-foreground whitespace-nowrap">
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
                      {txTags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {txTags.map((tagItem) => (
                            <Badge
                              key={tagItem.id}
                              variant="default"
                              className="rounded-md px-1.5 py-0 text-[10px]"
                            >
                              #{tagItem.name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {cat ? (
                        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary pl-1 pr-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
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
                        "text-right font-mono font-bold tabular-nums whitespace-nowrap",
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
                    <TableCell
                      className="pr-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onEditTransaction(tx)}
                        className="h-7 px-2.5 text-xs"
                      >
                        <Pencil className="size-3" />
                        {t("common.edit")}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <span>
            {t("tx.pageInfo", {
              page: safePage,
              total: totalPages,
              count: filtered.length.toLocaleString(locale),
            })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="size-3.5" />
              {t("tx.prev")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              {t("tx.next")}
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
