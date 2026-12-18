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
import { IvyColorBadge } from "@/components/IvyIcon";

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
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Quản lý Giao dịch
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Tìm kiếm, lọc và thêm/sửa/xóa mềm đồng bộ trực tiếp Supabase (phím tắt{" "}
            <kbd className="rounded bg-[var(--bg-surface-variant)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)]">
              N
            </kbd>{" "}
            để thêm nhanh)
          </p>
        </div>

        <button
          type="button"
          onClick={onAddTransaction}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#12B880] hover:bg-[#10A372] px-4 py-2.5 text-sm font-bold text-white transition cursor-pointer shrink-0 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Thêm giao dịch
        </button>
      </div>

      {/* Filters Panel */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tiêu đề, ghi chú, danh mục..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[#5C3DF5] focus:outline-none"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
          >
            <option value="ALL">
              {startDayOfMonth > 1 ? "Tất cả các kỳ" : "Tất cả các tháng"}
            </option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {formatFinancialPeriodLabel(m, startDayOfMonth)}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
          >
            <option value="ALL">Mọi loại GD</option>
            <option value="EXPENSE">Chi tiêu</option>
            <option value="INCOME">Thu nhập</option>
            <option value="TRANSFER">Chuyển khoản</option>
          </select>

          <select
            value={accountFilter}
            onChange={(e) => {
              setAccountFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
          >
            <option value="ALL">Tất cả tài khoản</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
          >
            <option value="ALL">Tất cả danh mục</option>
            <option value="NONE">Chưa phân loại</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Tag pills + Reset + Filtered Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--text-muted)] mr-1">Tag:</span>
            <button
              type="button"
              onClick={() => {
                setTagFilter("ALL");
                setPage(1);
              }}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer ${
                tagFilter === "ALL"
                  ? "border-[#5C3DF5] bg-[#5C3DF5]/15 text-[#7B62F5] dark:text-[#9987F5]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]"
              }`}
            >
              Tất cả
            </button>
            {tags.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTagFilter(tagFilter === t.id ? "ALL" : t.id);
                  setPage(1);
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer ${
                  tagFilter === t.id
                    ? "border-[#5C3DF5] bg-[#5C3DF5]/15 text-[#7B62F5] dark:text-[#9987F5]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                #{t.name}
              </button>
            ))}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="ml-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#F57A3D] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Xóa lọc
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <span className="text-[var(--text-muted)]">
              Khớp:{" "}
              <strong className="text-[var(--text-primary)]">
                {filtered.length.toLocaleString("vi-VN")}
              </strong>
            </span>
            <span className="text-[#12B880] font-semibold">
              Thu:{" "}
              {hideBalance || hideIncome
                ? HIDDEN_AMOUNT_MASK
                : `+${formatDisplayAmount(
                    summary.income,
                    defaultCurrency,
                    false
                  )}`}
            </span>
            <span className="text-[#F53D3D] font-semibold">
              Chi:{" "}
              {hideBalance
                ? HIDDEN_AMOUNT_MASK
                : `-${formatDisplayAmount(
                    summary.expense,
                    defaultCurrency,
                    false
                  )}`}
            </span>
            <span
              className={
                summary.net >= 0
                  ? "text-[#12B880] font-bold"
                  : "text-[#F53D3D] font-bold"
              }
            >
              Ròng:{" "}
              {hideBalance || hideIncome
                ? HIDDEN_AMOUNT_MASK
                : `${summary.net >= 0 ? "+" : ""}${formatDisplayAmount(
                    summary.net,
                    defaultCurrency,
                    false
                  )}`}
            </span>
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/60 text-left text-xs text-[var(--text-muted)]">
                <th className="py-3 pl-4 pr-3 font-medium">Thời gian</th>
                <th className="py-3 px-3 font-medium">Nội dung</th>
                <th className="py-3 px-3 font-medium">Danh mục</th>
                <th className="py-3 px-3 font-medium">Tài khoản</th>
                <th className="py-3 px-3 font-medium text-right">Số tiền</th>
                <th className="py-3 pl-3 pr-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {pageItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-sm text-[var(--text-muted)]"
                  >
                    Không tìm thấy giao dịch nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                pageItems.map((tx) => {
                  const acc = accountMap.get(tx.account_id);
                  const toAcc = tx.to_account_id
                    ? accountMap.get(tx.to_account_id)
                    : undefined;
                  const cat = tx.category_id
                    ? categoryMap.get(tx.category_id)
                    : undefined;
                  const txTags = (txTagsMap[tx.id] ?? [])
                    .map((tid) => tagMap.get(tid))
                    .filter((t): t is TagRow => Boolean(t));
                  const amt = Number(tx.amount) || 0;

                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-[var(--bg-surface-variant)]/50 transition"
                    >
                      <td className="py-3 pl-4 pr-3 text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {formatDateTimeVi(tx.date_time)}
                      </td>
                      <td className="py-3 px-3">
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
                        {txTags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {txTags.map((t) => (
                              <span
                                key={t.id}
                                className="rounded-md bg-[#5C3DF5]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#7B62F5] dark:text-[#9987F5]"
                              >
                                #{t.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {cat ? (
                          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] pl-1 pr-2.5 py-0.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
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
                      <td className="py-3 px-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                        {tx.type === "TRANSFER"
                          ? `${acc?.name ?? "?"} → ${toAcc?.name ?? "?"}`
                          : acc?.name ?? "?"}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold tabular-nums whitespace-nowrap ${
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
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] hover:border-[#5C3DF5]/50 px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          Sửa
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-muted)]">
          <span>
            Trang <strong className="text-[var(--text-primary)]">{safePage}</strong> / {totalPages} (
            {filtered.length.toLocaleString("vi-VN")} giao dịch)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] disabled:opacity-40 px-3 py-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Trước
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] disabled:opacity-40 px-3 py-1.5 text-[var(--text-primary)] cursor-pointer"
            >
              Sau
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
