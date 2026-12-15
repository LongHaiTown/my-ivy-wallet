"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { X, Loader2, Trash2 } from "lucide-react";
import type {
  AccountRow,
  CategoryRow,
  TagRow,
  TransactionRow,
} from "@/lib/finance";
import {
  createTransactionAction,
  softDeleteTransactionAction,
  updateTransactionAction,
  type TxType,
} from "@/app/transactions/actions";

interface Props {
  open: boolean;
  editingTx: TransactionRow | null;
  initialTagIds: string[];
  accounts: AccountRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  onClose: () => void;
}

function toLocalDateTimeInputValue(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function TransactionModal({
  open,
  editingTx,
  initialTagIds,
  accounts,
  categories,
  tags,
  onClose,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [type, setType] = useState<TxType>("EXPENSE");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? "");
  const [toAmount, setToAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dateTimeLocal, setDateTimeLocal] = useState(
    toLocalDateTimeInputValue(null)
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    if (editingTx) {
      setType(editingTx.type as TxType);
      setAmount(String(editingTx.amount));
      setAccountId(editingTx.account_id);
      setToAccountId(editingTx.to_account_id ?? accounts[1]?.id ?? "");
      setToAmount(
        editingTx.to_amount !== null ? String(editingTx.to_amount) : ""
      );
      setCategoryId(editingTx.category_id ?? "");
      setTitle(editingTx.title ?? "");
      setDescription(editingTx.description ?? "");
      setDateTimeLocal(toLocalDateTimeInputValue(editingTx.date_time));
      setSelectedTags(initialTagIds);
    } else {
      setType("EXPENSE");
      setAmount("");
      setAccountId(accounts[0]?.id ?? "");
      setToAccountId(accounts[1]?.id ?? accounts[0]?.id ?? "");
      setToAmount("");
      setCategoryId("");
      setTitle("");
      setDescription("");
      setDateTimeLocal(toLocalDateTimeInputValue(null));
      setSelectedTags([]);
    }
  }, [open, editingTx, initialTagIds, accounts]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function toggleTag(id: string) {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount);
    const parsedToAmount = toAmount.trim() ? Number(toAmount) : null;

    startTransition(async () => {
      const payload = {
        type,
        amount: parsedAmount,
        accountId,
        toAccountId: type === "TRANSFER" ? toAccountId : null,
        toAmount: type === "TRANSFER" ? parsedToAmount : null,
        categoryId: type === "TRANSFER" ? null : categoryId || null,
        title: title.trim() || null,
        description: description.trim() || null,
        dateTimeIso: new Date(dateTimeLocal).toISOString(),
        tagIds: selectedTags,
      };

      const res = editingTx
        ? await updateTransactionAction(editingTx.id, payload)
        : await createTransactionAction(payload);

      if (!res.ok) {
        setError(res.error ?? "Đã xảy ra lỗi.");
        return;
      }
      onClose();
    });
  }

  function handleDelete() {
    if (!editingTx) return;
    setError(null);
    startTransition(async () => {
      const res = await softDeleteTransactionAction(editingTx.id);
      if (!res.ok) {
        setError(res.error ?? "Không thể xóa giao dịch.");
        return;
      }
      onClose();
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-100">
            {editingTx ? "Chỉnh sửa giao dịch" : "Thêm giao dịch mới"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Type Switcher */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950 p-1 border border-slate-800">
            {(
              [
                { id: "EXPENSE", label: "Chi tiêu", active: "bg-rose-500 text-slate-950" },
                { id: "INCOME", label: "Thu nhập", active: "bg-emerald-500 text-slate-950" },
                { id: "TRANSFER", label: "Chuyển khoản", active: "bg-sky-500 text-slate-950" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setType(tab.id)}
                className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                  type === tab.id
                    ? tab.active
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Amount & DateTime */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Số tiền (VND) *
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="50000"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Thời gian *
              </label>
              <input
                type="datetime-local"
                required
                value={dateTimeLocal}
                onChange={(e) => setDateTimeLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Accounts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {type === "TRANSFER" ? "Từ tài khoản *" : "Tài khoản *"}
              </label>
              <select
                required
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency ?? "VND"})
                  </option>
                ))}
              </select>
            </div>

            {type === "TRANSFER" ? (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Đến tài khoản *
                </label>
                <select
                  required
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency ?? "VND"})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Danh mục
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">— Chưa phân loại —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {type === "TRANSFER" && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Số tiền nhận ở tài khoản đích (để trống nếu cùng tiền tệ)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={toAmount}
                onChange={(e) => setToAmount(e.target.value)}
                placeholder="Mặc định bằng số tiền gửi"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {/* Title & Description */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Tiêu đề
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Cà phê sáng, Tiền điện tháng 12..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Ghi chú
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú thêm (không bắt buộc)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none resize-none"
            />
          </div>

          {/* Tags (JARS) */}
          {tags.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Tags
              </label>
              <div className="flex flex-wrap gap-2">
                {tags.map((t) => {
                  const active = selectedTags.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTag(t.id)}
                      className={`rounded-full px-3 py-1 text-xs font-medium border transition cursor-pointer ${
                        active
                          ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                          : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      #{t.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <div>
              {editingTx && !confirmDelete && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirmDelete(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-medium text-rose-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa
                </button>
              )}
              {editingTx && confirmDelete && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleDelete}
                    className="rounded-xl bg-rose-500 hover:bg-rose-400 px-3 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    Xác nhận xóa mềm
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setConfirmDelete(false)}
                    className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className="rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-slate-950 transition cursor-pointer"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingTx ? "Lưu thay đổi" : "Tạo giao dịch"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
