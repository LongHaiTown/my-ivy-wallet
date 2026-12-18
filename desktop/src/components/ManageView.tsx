import { useState, type FormEvent } from "react";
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
  CheckCircle2,
  Settings,
} from "lucide-react";
import type {
  AccountWithBalance,
  BudgetProgress,
  CategoryRow,
} from "@/lib/finance";
import { argbIntToHex, formatDisplayAmount } from "@/lib/format";
import { useSettings } from "@/lib/settings";
import {
  saveAccount,
  softDeleteAccount,
  saveCategory,
  softDeleteCategory,
  saveBudget,
  softDeleteBudget,
} from "@/lib/actions";
import { exportBackupJson, exportTransactionsCsv } from "@/lib/export";
import { IVY_ICON_NAMES } from "@/lib/ivyIcons";
import {
  IVY_COLOR_PRESETS,
  IvyColorBadge,
  IvyIcon,
} from "@/components/IvyIcon";

interface Props {
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  categoryUsage: Record<string, number>;
  budgetsProgress: BudgetProgress[];
  activeMonthLabel: string;
  onChanged: () => Promise<void>;
  onOpenSettings?: () => void;
}

type TabKey = "accounts" | "categories" | "budgets";

export function ManageView({
  accounts,
  categories,
  categoryUsage,
  budgetsProgress,
  activeMonthLabel,
  onChanged,
  onOpenSettings,
}: Props) {
  const {
    settings: { defaultCurrency, hideBalance },
  } = useSettings();
  const [tab, setTab] = useState<TabKey>("accounts");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "json" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Account Modal State
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAccId, setEditingAccId] = useState<string | undefined>();
  const [accName, setAccName] = useState("");
  const [accCurrency, setAccCurrency] = useState("VND");
  const [accColor, setAccColor] = useState("#12B880");
  const [accIcon, setAccIcon] = useState<string>("account");
  const [accInclude, setAccInclude] = useState(true);

  // Category Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | undefined>();
  const [catName, setCatName] = useState("");
  const [catColor, setCatColor] = useState("#5C3DF5");
  const [catIcon, setCatIcon] = useState<string>("category");

  // Budget Modal State
  const [budModalOpen, setBudModalOpen] = useState(false);
  const [editingBudId, setEditingBudId] = useState<string | undefined>();
  const [budName, setBudName] = useState("");
  const [budAmount, setBudAmount] = useState("");
  const [budCatIds, setBudCatIds] = useState<string[]>([]);
  const [budAccIds, setBudAccIds] = useState<string[]>([]);

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  async function handleExport(kind: "csv" | "json") {
    setError(null);
    setNotice(null);
    setExporting(kind);
    try {
      const res =
        kind === "csv"
          ? await exportTransactionsCsv()
          : await exportBackupJson();
      if (res.saved) {
        setNotice(`Đã xuất file thành công: ${res.path ?? ""}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xuất file thất bại.");
    } finally {
      setExporting(null);
    }
  }

  function openNewAccount() {
    setError(null);
    setEditingAccId(undefined);
    setAccName("");
    setAccCurrency(defaultCurrency);
    setAccColor("#12B880");
    setAccIcon("account");
    setAccInclude(true);
    setAccModalOpen(true);
  }

  function openEditAccount(acc: AccountWithBalance) {
    setError(null);
    setEditingAccId(acc.id);
    setAccName(acc.name);
    setAccCurrency(acc.currency ?? "VND");
    setAccColor(argbIntToHex(acc.color));
    setAccIcon(acc.icon ?? "account");
    setAccInclude(acc.include_in_balance);
    setAccModalOpen(true);
  }

  async function submitAccount(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await saveAccount({
        id: editingAccId,
        name: accName,
        currency: accCurrency,
        colorHex: accColor,
        icon: accIcon,
        includeInBalance: accInclude,
        orderNum: accounts.length,
      });
      if (!res.ok) {
        setError(res.error ?? "Lỗi lưu tài khoản.");
        return;
      }
      await onChanged();
      setAccModalOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount(id: string) {
    if (
      !window.confirm(
        "Xóa mềm tài khoản này? Dữ liệu lịch sử giao dịch vẫn được giữ lại."
      )
    )
      return;
    setBusy(true);
    try {
      const res = await softDeleteAccount(id);
      if (!res.ok) setError(res.error ?? "Không thể xóa tài khoản.");
      else await onChanged();
    } finally {
      setBusy(false);
    }
  }

  function openNewCategory() {
    setError(null);
    setEditingCatId(undefined);
    setCatName("");
    setCatColor("#5C3DF5");
    setCatIcon("category");
    setCatModalOpen(true);
  }

  function openEditCategory(cat: CategoryRow) {
    setError(null);
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatColor(argbIntToHex(cat.color));
    setCatIcon(cat.icon ?? "category");
    setCatModalOpen(true);
  }

  async function submitCategory(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await saveCategory({
        id: editingCatId,
        name: catName,
        colorHex: catColor,
        icon: catIcon,
        orderNum: categories.length + 1,
      });
      if (!res.ok) {
        setError(res.error ?? "Lỗi lưu danh mục.");
        return;
      }
      await onChanged();
      setCatModalOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function deleteCategory(id: string) {
    if (!window.confirm("Xóa mềm danh mục này?")) return;
    setBusy(true);
    try {
      const res = await softDeleteCategory(id);
      if (!res.ok) setError(res.error ?? "Không thể xóa danh mục.");
      else await onChanged();
    } finally {
      setBusy(false);
    }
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

  async function submitBudget(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await saveBudget({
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
      await onChanged();
      setBudModalOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function deleteBudget(id: string) {
    if (!window.confirm("Xóa mềm ngân sách này?")) return;
    setBusy(true);
    try {
      const res = await softDeleteBudget(id);
      if (!res.ok) setError(res.error ?? "Không thể xóa ngân sách.");
      else await onChanged();
    } finally {
      setBusy(false);
    }
  }

  function toggleListItem(
    list: string[],
    id: string,
    setter: (v: string[]) => void
  ) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  return (
    <div className="space-y-6">
      {/* Header + Native Rust Export buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Quản lý Danh mục, Tài khoản & Sao lưu
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Đồng bộ màu ARGB + bộ 80 icon Android <code>shared/ui</code>, cập nhật{" "}
            <code>updated_at</code> và xóa mềm <code>deleted_at</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#12B880] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
          >
            {exporting === "csv" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#12B880]" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#12B880]" />
            )}
            Xuất CSV (Excel)
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport("json")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#5C3DF5] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
          >
            {exporting === "json" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5C3DF5]" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#5C3DF5]" />
            )}
            Xuất Backup JSON
          </button>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#5C3DF5] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5 text-[#5C3DF5]" />
              Cài đặt & Nhập dữ liệu
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#12B880]/35 bg-[#12B880]/10 px-4 py-3 text-xs text-[#12B880] font-medium">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#F53D3D]/35 bg-[#F53D3D]/10 px-4 py-3 text-xs text-[#F56262]">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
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
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                tab === key
                  ? "bg-[#5C3DF5] text-white shadow-sm"
                  : "bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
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
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#12B880]/15 hover:bg-[#12B880]/25 border border-[#12B880]/35 px-3.5 py-2 text-xs font-bold text-[#12B880] transition cursor-pointer"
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
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <IvyColorBadge
                    colorHex={argbIntToHex(acc.color)}
                    icon={acc.icon}
                    size="md"
                    fallback="account"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--text-primary)] truncate">
                      {acc.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {acc.currency ?? defaultCurrency} •{" "}
                      {acc.include_in_balance
                        ? "Tính vào số dư"
                        : "Ví tiết kiệm (Saving)"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditAccount(acc)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-variant)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => deleteAccount(acc.id)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[#F53D3D]/15 hover:text-[#F53D3D] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {formatDisplayAmount(
                  acc.balance,
                  acc.currency || defaultCurrency,
                  hideBalance
                )}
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
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <IvyColorBadge
                  colorHex={argbIntToHex(cat.color)}
                  icon={cat.icon}
                  size="md"
                  fallback="category"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {cat.name}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {(categoryUsage[cat.id] ?? 0).toLocaleString("vi-VN")} giao dịch
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditCategory(cat)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-variant)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => deleteCategory(cat.id)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[#F53D3D]/15 hover:text-[#F53D3D] cursor-pointer"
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
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[var(--text-primary)]">
                      {budget.name}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      {activeMonthLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditBudget(bp)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-variant)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => deleteBudget(budget.id)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[#F53D3D]/15 hover:text-[#F53D3D] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-secondary)]">
                      Đã chi:{" "}
                      <strong>
                        {formatDisplayAmount(spent, defaultCurrency, hideBalance)}
                      </strong>
                    </span>
                    <span
                      className={
                        over
                          ? "text-[#F53D3D] font-bold"
                          : "text-[#12B880] font-bold"
                      }
                    >
                      {percent}% /{" "}
                      {formatDisplayAmount(
                        Number(budget.amount),
                        defaultCurrency,
                        hideBalance
                      )}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-variant)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, percent)}%`,
                        backgroundColor: over ? "#F53D3D" : "#12B880",
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(budget.category_ids ?? []).length === 0 ? (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Áp dụng cho tất cả danh mục
                    </span>
                  ) : (
                    (budget.category_ids ?? []).map((cid) => {
                      const c = categoryMap.get(cid);
                      return (
                        <span
                          key={cid}
                          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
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
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 max-h-[86vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <IvyColorBadge
                  colorHex={accColor}
                  icon={accIcon}
                  size="md"
                  fallback="account"
                />
                <h2 className="text-base font-bold">
                  {editingAccId ? "Sửa tài khoản" : "Thêm tài khoản mới"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAccModalOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitAccount} className="space-y-4">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Tên tài khoản *
                </label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Tiền tệ
                  </label>
                  <input
                    type="text"
                    value={accCurrency}
                    onChange={(e) => setAccCurrency(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Màu tùy chọn
                  </label>
                  <input
                    type="color"
                    value={accColor}
                    onChange={(e) => setAccColor(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1 cursor-pointer"
                  />
                </div>
              </div>

              {/* Ivy Color Presets */}
              <div className="flex flex-wrap gap-2">
                {IVY_COLOR_PRESETS.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    title={p.name}
                    onClick={() => setAccColor(p.hex)}
                    className={`h-7 w-7 rounded-full cursor-pointer transition ${
                      accColor.toLowerCase() === p.hex.toLowerCase()
                        ? "ring-2 ring-offset-2 ring-[#5C3DF5]"
                        : ""
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                ))}
              </div>

              {/* Android Icon Picker */}
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Biểu tượng Ivy Android ({accIcon})
                </label>
                <div className="grid grid-cols-8 gap-1.5 max-h-36 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2">
                  {IVY_ICON_NAMES.map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      title={iconName}
                      onClick={() => setAccIcon(iconName)}
                      className={`h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer transition ${
                        accIcon === iconName
                          ? "bg-[#5C3DF5] text-white"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-variant)]"
                      }`}
                    >
                      <IvyIcon name={iconName} className="h-5 w-5" />
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={accInclude}
                  onChange={(e) => setAccInclude(e.target.checked)}
                />
                Tính vào Số dư khả dụng (bỏ chọn nếu là ví Tiết kiệm / Saving)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAccModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#12B880] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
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
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 max-h-[86vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <IvyColorBadge
                  colorHex={catColor}
                  icon={catIcon}
                  size="md"
                  fallback="category"
                />
                <h2 className="text-base font-bold">
                  {editingCatId ? "Sửa danh mục" : "Thêm danh mục mới"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitCategory} className="space-y-4">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Tên danh mục *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Màu hiển thị
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value)}
                    className="h-10 w-16 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1 cursor-pointer"
                  />
                  <div className="flex flex-wrap gap-2">
                    {IVY_COLOR_PRESETS.map((p) => (
                      <button
                        key={p.hex}
                        type="button"
                        title={p.name}
                        onClick={() => setCatColor(p.hex)}
                        className={`h-7 w-7 rounded-full cursor-pointer transition ${
                          catColor.toLowerCase() === p.hex.toLowerCase()
                            ? "ring-2 ring-offset-2 ring-[#5C3DF5]"
                            : ""
                        }`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Android Icon Picker */}
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Biểu tượng Ivy Android ({catIcon})
                </label>
                <div className="grid grid-cols-8 gap-1.5 max-h-40 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2">
                  {IVY_ICON_NAMES.map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      title={iconName}
                      onClick={() => setCatIcon(iconName)}
                      className={`h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer transition ${
                        catIcon === iconName
                          ? "bg-[#5C3DF5] text-white"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-variant)]"
                      }`}
                    >
                      <IvyIcon name={iconName} className="h-5 w-5" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#12B880] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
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
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingBudId ? "Sửa ngân sách" : "Thêm ngân sách mới"}
              </h2>
              <button
                type="button"
                onClick={() => setBudModalOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitBudget} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Tên ngân sách *
                  </label>
                  <input
                    type="text"
                    required
                    value={budName}
                    onChange={(e) => setBudName(e.target.value)}
                    placeholder="Ví dụ: NEC, Ăn uống..."
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Hạn mức / tháng (VND) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={budAmount}
                    onChange={(e) => setBudAmount(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Danh mục áp dụng (để trống = tất cả)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => {
                    const active = budCatIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          toggleListItem(budCatIds, c.id, setBudCatIds)
                        }
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                          active
                            ? "border-[#12B880] bg-[#12B880]/15 text-[#12B880]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]"
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Tài khoản áp dụng (để trống = tất cả)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {accounts.map((a) => {
                    const active = budAccIds.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() =>
                          toggleListItem(budAccIds, a.id, setBudAccIds)
                        }
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                          active
                            ? "border-[#5C3DF5] bg-[#5C3DF5]/15 text-[#7B62F5] dark:text-[#9987F5]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]"
                        }`}
                      >
                        {a.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBudModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#12B880] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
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
