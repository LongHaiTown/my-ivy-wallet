"use client";

import { useEffect, useMemo, useState } from "react";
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
import { getMonthKey } from "@/lib/finance";
import { argbIntToHex, formatCurrency, formatDateTimeVi } from "@/lib/format";
import { TransactionModal } from "@/components/TransactionModal";

interface Props {
  transactions: TransactionRow[];
  accounts: AccountRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  txTagsMap: Record<string, string[]>;
}

const PAGE_SIZE = 50;

export function TransactionsClient({
  transactions,
  accounts,
  categories,
  tags,
  txTagsMap,
}: Props) {
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [tagFilter, setTagFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRow | null>(null);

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
      if (tx.date_time) set.add(getMonthKey(new Date(tx.date_time)));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  // Keyboard shortcut: press 'n' to open New Transaction modal
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (modalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setEditingTx(null);
        setModalOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "ALL" && tx.type !== typeFilter) return false;
      if (monthFilter !== "ALL") {
        if (!tx.date_time) return false;
        if (getMonthKey(new Date(tx.date_time)) !== monthFilter) return false;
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
  ]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (!tx.date_time) continue;
      const amt = Number(tx.amount) || 0;
      if (tx.type === "INCOME") income += amt;
      else if (tx.type === "EXPENSE") expense += amt;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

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
          <h1 className="text-xl font-bold tracking-tight text-slate-100">
            Quản lý Giao dịch
          </h1>
          <p className="text-xs text-slate-400">
            Tìm kiếm, lọc và thêm/sửa/xóa mềm đồng bộ trực tiếp với Supabase (phím tắt{" "}
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200">
              N
            </kbd>{" "}
            để thêm nhanh)
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingTx(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Thêm giao dịch
        </button>
      </div>

      {/* Filters Panel */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tiêu đề, ghi chú, danh mục..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="ALL">Tất cả các tháng</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                Tháng {m.slice(5)}/{m.slice(0, 4)}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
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
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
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
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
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
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Tag:</span>
            <button
              type="button"
              onClick={() => {
                setTagFilter("ALL");
                setPage(1);
              }}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border cursor-pointer ${
                tagFilter === "ALL"
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 bg-slate-950 text-slate-400"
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
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border cursor-pointer ${
                  tagFilter === t.id
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                #{t.name}
              </button>
            ))}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="ml-2 inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Xóa lọc
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <span className="text-slate-400">
              Khớp:{" "}
              <strong className="text-slate-100">
                {filtered.length.toLocaleString("vi-VN")}
              </strong>
            </span>
            <span className="text-emerald-400">
              Thu: +{formatCurrency(summary.income)}
            </span>
            <span className="text-rose-400">
              Chi: -{formatCurrency(summary.expense)}
            </span>
            <span
              className={
                summary.net >= 0 ? "text-emerald-300 font-medium" : "text-rose-300 font-medium"
              }
            >
              Ròng: {summary.net >= 0 ? "+" : ""}
              {formatCurrency(summary.net)}
            </span>
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-left text-xs text-slate-400">
                <th className="py-3 pl-4 pr-3 font-medium">Thời gian</th>
                <th className="py-3 px-3 font-medium">Nội dung</th>
                <th className="py-3 px-3 font-medium">Danh mục</th>
                <th className="py-3 px-3 font-medium">Tài khoản</th>
                <th className="py-3 px-3 font-medium text-right">Số tiền</th>
                <th className="py-3 pl-3 pr-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {pageItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-sm text-slate-500"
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
                    <tr key={tx.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 pl-4 pr-3 text-xs text-slate-400 whitespace-nowrap">
                        {formatDateTimeVi(tx.date_time)}
                      </td>
                      <td className="py-3 px-3">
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
                        {txTags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {txTags.map((t) => (
                              <span
                                key={t.id}
                                className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300"
                              >
                                #{t.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {cat ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/70 bg-slate-950 px-2.5 py-0.5 text-xs text-slate-300 whitespace-nowrap">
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
                      <td className="py-3 px-3 text-xs text-slate-300 whitespace-nowrap">
                        {tx.type === "TRANSFER"
                          ? `${acc?.name ?? "?"} → ${toAcc?.name ?? "?"}`
                          : acc?.name ?? "?"}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-semibold tabular-nums whitespace-nowrap ${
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
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTx(tx);
                            setModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 px-2.5 py-1 text-xs text-slate-300 transition cursor-pointer"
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
        <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
          <span>
            Trang <strong className="text-slate-200">{safePage}</strong> / {totalPages} (
            {filtered.length.toLocaleString("vi-VN")} giao dịch)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 disabled:opacity-40 px-3 py-1.5 text-slate-200 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Trước
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 disabled:opacity-40 px-3 py-1.5 text-slate-200 cursor-pointer"
            >
              Sau
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <TransactionModal
        open={modalOpen}
        editingTx={editingTx}
        initialTagIds={editingTx ? txTagsMap[editingTx.id] ?? [] : []}
        accounts={accounts}
        categories={categories}
        tags={tags}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
