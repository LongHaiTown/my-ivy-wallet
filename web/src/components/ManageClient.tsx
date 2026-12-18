"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  Wallet,
  Tags,
  Target,
  Download,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  X,
} from "lucide-react";
import type {
  AccountWithBalance,
  BudgetProgress,
  CategoryRow,
} from "@/lib/finance";
import { argbIntToHex, formatCurrency } from "@/lib/format";
import {
  saveAccountAction,
  softDeleteAccountAction,
  saveCategoryAction,
  softDeleteCategoryAction,
  saveBudgetAction,
  softDeleteBudgetAction,
} from "@/app/manage/actions";

interface Props {
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  categoryUsage: Record<string, number>;
  budgetsProgress: BudgetProgress[];
  activeMonthLabel: string;
}

type TabKey = "accounts" | "categories" | "budgets";

export function ManageClient({
  accounts,
  categories,
  categoryUsage,
  budgetsProgress,
  activeMonthLabel,
}: Props) {
  const [tab, setTab] = useState<TabKey>("accounts");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Account Modal State
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAccId, setEditingAccId] = useState<string | undefined>();
  const [accName, setAccName] = useState("");
  const [accCurrency, setAccCurrency] = useState("VND");
  const [accColor, setAccColor] = useState("#14b8a6");
  const [accInclude, setAccInclude] = useState(true);

  // Category Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | undefined>();
  const [catName, setCatName] = useState("");
  const [catColor, setCatColor] = useState("#14b8a6");

  // Budget Modal State
  const [budModalOpen, setBudModalOpen] = useState(false);
  const [editingBudId, setEditingBudId] = useState<string | undefined>();
  const [budName, setBudName] = useState("");
  const [budAmount, setBudAmount] = useState("");
  const [budCatIds, setBudCatIds] = useState<string[]>([]);
  const [budAccIds, setBudAccIds] = useState<string[]>([]);

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  function openNewAccount() {
    setError(null);
    setEditingAccId(undefined);
    setAccName("");
    setAccCurrency("VND");
    setAccColor("#14b8a6");
    setAccInclude(true);
    setAccModalOpen(true);
  }

  function openEditAccount(acc: AccountWithBalance) {
    setError(null);
    setEditingAccId(acc.id);
    setAccName(acc.name);
    setAccCurrency(acc.currency ?? "VND");
    setAccColor(argbIntToHex(acc.color));
    setAccInclude(acc.include_in_balance);
    setAccModalOpen(true);
  }

  function submitAccount(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await saveAccountAction({
        id: editingAccId,
        name: accName,
        currency: accCurrency,
        colorHex: accColor,
        includeInBalance: accInclude,
        orderNum: accounts.length,
      });
      if (!res.ok) {
        setError(res.error ?? "Lỗi lưu tài khoản.");
        return;
      }
      setAccModalOpen(false);
    });
  }

  function deleteAccount(id: string) {
    if (!confirm("Xóa mềm tài khoản này? Dữ liệu lịch sử giao dịch vẫn được giữ lại.")) return;
    startTransition(async () => {
      const res = await softDeleteAccountAction(id);
      if (!res.ok) setError(res.error ?? "Không thể xóa tài khoản.");
    });
  }

  function openNewCategory() {
    setError(null);
    setEditingCatId(undefined);
    setCatName("");
    setCatColor("#6366f1");
    setCatModalOpen(true);
  }

  function openEditCategory(cat: CategoryRow) {
    setError(null);
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatColor(argbIntToHex(cat.color));
    setCatModalOpen(true);
  }

  function submitCategory(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await saveCategoryAction({
        id: editingCatId,
        name: catName,
        colorHex: catColor,
        orderNum: categories.length + 1,
      });
      if (!res.ok) {
        setError(res.error ?? "Lỗi lưu danh mục.");
        return;
      }
      setCatModalOpen(false);
    });
  }

  function deleteCategory(id: string) {
    if (!confirm("Xóa mềm danh mục này?")) return;
    startTransition(async () => {
      const res = await softDeleteCategoryAction(id);
      if (!res.ok) setError(res.error ?? "Không thể xóa danh mục.");
    });
  }

  function openNewBudget() {
    setError(null);
    setEditingBudId(undefined);
    setBudName("");
    setBudAmount("");
    setBudCatIds([]);
    setBudAccIds([]);
    setBudModalOpen(true);
  }

  function openEditBudget(bp: BudgetProgress) {
    setError(null);
    setEditingBudId(bp.budget.id);
    setBudName(bp.budget.name);
    setBudAmount(String(bp.budget.amount));
    setBudCatIds(bp.budget.category_ids ?? []);
    setBudAccIds(bp.budget.account_ids ?? []);
    setBudModalOpen(true);
  }

  function submitBudget(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await saveBudgetAction({
        id: editingBudId,
        name: budName,
        amount: Number(budAmount),
        categoryIds: budCatIds,
        accountIds: budAccIds,
        orderId: budgetsProgress.length,
      });
      if (!res.ok) {
        setError(res.error ?? "Lỗi lưu ngân sách.");
        return;
      }
      setBudModalOpen(false);
    });
  }

  function deleteBudget(id: string) {
    if (!confirm("Xóa mềm ngân sách này?")) return;
    startTransition(async () => {
      const res = await softDeleteBudgetAction(id);
      if (!res.ok) setError(res.error ?? "Không thể xóa ngân sách.");
    });
  }

  function toggleListItem(list: string[], id: string, setter: (v: string[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  return (
    <div className="space-y-6">
      {/* Header + Export buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100">
            Quản lý Danh mục, Tài khoản & Sao lưu
          </h1>
          <p className="text-xs text-slate-400">
            Mọi chỉnh sửa đều cập nhật <code>updated_at</code> và xóa mềm <code>deleted_at</code> chuẩn đồng bộ M5
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/export?format=csv"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            Xuất CSV (Excel)
          </a>
          <a
            href="/api/export?format=json"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            Xuất Backup JSON
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          {(
            [
              { key: "accounts", label: `Tài khoản (${accounts.length})`, icon: Wallet },
              { key: "categories", label: `Danh mục (${categories.length})`, icon: Tags },
              { key: "budgets", label: `Ngân sách (${budgetsProgress.length})`, icon: Target },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                tab === key
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-900 text-slate-400 hover:text-slate-100 border border-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (tab === "accounts") openNewAccount();
            else if (tab === "categories") openNewCategory();
            else openNewBudget();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {tab === "accounts"
            ? "Thêm tài khoản"
            : tab === "categories"
              ? "Thêm danh mục"
              : "Thêm ngân sách"}
        </button>
      </div>

      {/* TAB 1: ACCOUNTS */}
      {tab === "accounts" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-4 w-4 rounded-full shrink-0"
                    style={{ backgroundColor: argbIntToHex(acc.color) }}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 truncate">
                      {acc.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {acc.currency ?? "VND"} •{" "}
                      {acc.include_in_balance ? "Tính vào số dư" : "Ví tiết kiệm (Saving)"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditAccount(acc)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => deleteAccount(acc.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-xl font-bold tabular-nums text-white">
                {formatCurrency(acc.balance, acc.currency)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {tab === "categories" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-3.5 w-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: argbIntToHex(cat.color) }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-100 truncate">
                    {cat.name}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {(categoryUsage[cat.id] ?? 0).toLocaleString("vi-VN")} giao dịch
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditCategory(cat)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => deleteCategory(cat.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: BUDGETS */}
      {tab === "budgets" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgetsProgress.map((bp) => {
            const { budget, spent, percent } = bp;
            const over = percent > 100;
            return (
              <div
                key={budget.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-100">{budget.name}</h3>
                    <p className="text-xs text-slate-400">{activeMonthLabel}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditBudget(bp)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => deleteBudget(budget.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-slate-300">
                      Đã chi: <strong>{formatCurrency(spent)}</strong>
                    </span>
                    <span className={over ? "text-rose-400 font-semibold" : "text-emerald-400 font-semibold"}>
                      {percent}% / {formatCurrency(Number(budget.amount))}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${over ? "bg-rose-500" : "bg-emerald-500"}`}
                      style={{ width: `${Math.min(100, percent)}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(budget.category_ids ?? []).length === 0 ? (
                    <span className="text-[11px] text-slate-500">Áp dụng cho tất cả danh mục</span>
                  ) : (
                    (budget.category_ids ?? []).map((cid) => {
                      const c = categoryMap.get(cid);
                      return (
                        <span
                          key={cid}
                          className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300"
                        >
                          {c?.name ?? cid.slice(0, 6)}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ACCOUNT MODAL */}
      {accModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingAccId ? "Sửa tài khoản" : "Thêm tài khoản mới"}
              </h2>
              <button type="button" onClick={() => setAccModalOpen(false)} className="text-slate-400 hover:text-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitAccount} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tên tài khoản *</label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Tiền tệ</label>
                  <input
                    type="text"
                    value={accCurrency}
                    onChange={(e) => setAccCurrency(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Màu hiển thị</label>
                  <input
                    type="color"
                    value={accColor}
                    onChange={(e) => setAccColor(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 p-1 cursor-pointer"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={accInclude}
                  onChange={(e) => setAccInclude(e.target.checked)}
                  className="rounded border-slate-700"
                />
                Tính vào Số dư khả dụng (bỏ chọn nếu là ví Tiết kiệm / Saving)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAccModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer">
                  Hủy
                </button>
                <button type="submit" disabled={isPending} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer">
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CATEGORY MODAL */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingCatId ? "Sửa danh mục" : "Thêm danh mục mới"}
              </h2>
              <button type="button" onClick={() => setCatModalOpen(false)} className="text-slate-400 hover:text-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitCategory} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tên danh mục *</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Màu hiển thị</label>
                <input
                  type="color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 p-1 cursor-pointer"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCatModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer">
                  Hủy
                </button>
                <button type="submit" disabled={isPending} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer">
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BUDGET MODAL */}
      {budModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingBudId ? "Sửa ngân sách" : "Thêm ngân sách mới"}
              </h2>
              <button type="button" onClick={() => setBudModalOpen(false)} className="text-slate-400 hover:text-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitBudget} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Tên ngân sách *</label>
                  <input
                    type="text"
                    required
                    value={budName}
                    onChange={(e) => setBudName(e.target.value)}
                    placeholder="Ví dụ: NEC, Ăn uống..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Hạn mức / tháng (VND) *</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={budAmount}
                    onChange={(e) => setBudAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Danh mục áp dụng (để trống = tất cả)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => {
                    const active = budCatIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleListItem(budCatIds, c.id, setBudCatIds)}
                        className={`rounded-full px-2.5 py-1 text-xs border cursor-pointer ${
                          active
                            ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                            : "border-slate-700 bg-slate-950 text-slate-400"
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Tài khoản áp dụng (để trống = tất cả)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {accounts.map((a) => {
                    const active = budAccIds.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggleListItem(budAccIds, a.id, setBudAccIds)}
                        className={`rounded-full px-2.5 py-1 text-xs border cursor-pointer ${
                          active
                            ? "border-sky-500 bg-sky-500/20 text-sky-300"
                            : "border-slate-700 bg-slate-950 text-slate-400"
                        }`}
                      >
                        {a.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBudModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer">
                  Hủy
                </button>
                <button type="submit" disabled={isPending} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer">
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
