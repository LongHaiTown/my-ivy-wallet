import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  AccountRow,
  CategoryRow,
  TagRow,
  TransactionRow,
} from "@/lib/finance";
import {
  createTransaction,
  softDeleteTransaction,
  updateTransaction,
  type TxType,
} from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const NO_CATEGORY_VALUE = "__NONE__";

interface Props {
  open: boolean;
  editingTx: TransactionRow | null;
  initialTagIds: string[];
  accounts: AccountRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  onClose: () => void;
  onSaved: () => Promise<void>;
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
  onSaved,
}: Props) {
  const [saving, setSaving] = useState(false);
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
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDeleteDialogOpen(false);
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

  function toggleTag(id: string) {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        type,
        amount: Number(amount),
        accountId,
        toAccountId: type === "TRANSFER" ? toAccountId : null,
        toAmount:
          type === "TRANSFER" && toAmount.trim() ? Number(toAmount) : null,
        categoryId: type === "TRANSFER" ? null : categoryId || null,
        title: title.trim() || null,
        description: description.trim() || null,
        dateTimeIso: new Date(dateTimeLocal).toISOString(),
        tagIds: selectedTags,
      };

      const res = editingTx
        ? await updateTransaction(editingTx.id, payload)
        : await createTransaction(payload);

      if (!res.ok) {
        const msg = res.error ?? "Đã xảy ra lỗi.";
        setError(msg);
        toast.error(msg);
        return;
      }
      await onSaved();
      toast.success(
        editingTx ? "Đã cập nhật giao dịch." : "Đã tạo giao dịch mới."
      );
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingTx) return;
    setError(null);
    setSaving(true);
    try {
      const res = await softDeleteTransaction(editingTx.id);
      if (!res.ok) {
        const msg = res.error ?? "Không thể xóa giao dịch.";
        setError(msg);
        toast.error(msg);
        return;
      }
      await onSaved();
      toast.success("Đã xóa mềm giao dịch.");
      setDeleteDialogOpen(false);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !saving) onClose();
        }}
      >
        <DialogContent className="max-w-lg p-0 overflow-hidden gap-0">
          <DialogHeader className="border-b border-border px-6 py-4">
            <DialogTitle>
              {editingTx ? "Chỉnh sửa giao dịch" : "Thêm giao dịch mới"}
            </DialogTitle>
            <DialogDescription>
              {editingTx
                ? "Cập nhật thông tin giao dịch và đồng bộ tự động."
                : "Ghi nhận khoản thu, chi hoặc chuyển khoản giữa các ví."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="p-6 space-y-4 max-h-[80vh] overflow-y-auto"
          >
            {/* Type Switcher */}
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-secondary p-1 border border-border">
              {(
                [
                  {
                    id: "EXPENSE",
                    label: "Chi tiêu",
                    active: "bg-expense text-expense-foreground shadow-xs",
                  },
                  {
                    id: "INCOME",
                    label: "Thu nhập",
                    active: "bg-income text-income-foreground shadow-xs",
                  },
                  {
                    id: "TRANSFER",
                    label: "Chuyển khoản",
                    active: "bg-primary text-primary-foreground shadow-xs",
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setType(tab.id)}
                  className={cn(
                    "rounded-xl py-2 text-xs font-bold transition-all cursor-pointer",
                    type === tab.id
                      ? tab.active
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Amount & DateTime */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tx-amount">Số tiền (VND) *</Label>
                <Input
                  id="tx-amount"
                  type="number"
                  step="any"
                  min="0"
                  required
                  autoFocus
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="50000"
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tx-datetime">Thời gian *</Label>
                <Input
                  id="tx-datetime"
                  type="datetime-local"
                  required
                  value={dateTimeLocal}
                  onChange={(e) => setDateTimeLocal(e.target.value)}
                />
              </div>
            </div>

            {/* Accounts & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>
                  {type === "TRANSFER" ? "Từ tài khoản *" : "Tài khoản *"}
                </Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn tài khoản" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name} ({a.currency ?? "VND"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {type === "TRANSFER" ? (
                <div className="space-y-1.5">
                  <Label>Đến tài khoản *</Label>
                  <Select value={toAccountId} onValueChange={setToAccountId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Chọn tài khoản đích" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name} ({a.currency ?? "VND"})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>Danh mục</Label>
                  <Select
                    value={categoryId || NO_CATEGORY_VALUE}
                    onValueChange={(v) =>
                      setCategoryId(v === NO_CATEGORY_VALUE ? "" : v)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="— Chưa phân loại —" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CATEGORY_VALUE}>
                        — Chưa phân loại —
                      </SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {type === "TRANSFER" && (
              <div className="space-y-1.5">
                <Label htmlFor="tx-to-amount">
                  Số tiền nhận ở tài khoản đích (để trống nếu cùng tiền tệ)
                </Label>
                <Input
                  id="tx-to-amount"
                  type="number"
                  step="any"
                  min="0"
                  value={toAmount}
                  onChange={(e) => setToAmount(e.target.value)}
                  placeholder="Mặc định bằng số tiền gửi"
                  className="font-mono tabular-nums"
                />
              </div>
            )}

            {/* Title & Description */}
            <div className="space-y-1.5">
              <Label htmlFor="tx-title">Tiêu đề</Label>
              <Input
                id="tx-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Cà phê sáng, Tiền điện tháng 12..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-desc">Ghi chú</Label>
              <textarea
                id="tx-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú thêm (không bắt buộc)"
                className="w-full rounded-xl border border-input bg-[var(--bg-input)] px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 resize-none"
              />
            </div>

            {/* Tags (JARS) */}
            {tags.length > 0 && (
              <div className="space-y-1.5">
                <Label>Tags (6 chiếc lọ JARS)</Label>
                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => {
                    const active = selectedTags.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTag(t.id)}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        #{t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                {error}
              </div>
            )}

            {/* Footer Actions */}
            <DialogFooter className="flex-row items-center justify-between sm:justify-between pt-3 border-t border-border">
              <div>
                {editingTx && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => setDeleteDialogOpen(true)}
                    className="border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                    Xóa
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  disabled={saving}
                >
                  Đóng
                </Button>
                <Button
                  type="submit"
                  variant="income"
                  size="sm"
                  disabled={saving}
                >
                  {saving && <Loader2 className="size-3.5 animate-spin" />}
                  {editingTx ? "Lưu thay đổi" : "Tạo giao dịch"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Soft Delete Confirmation AlertDialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận xóa mềm giao dịch?</AlertDialogTitle>
            <AlertDialogDescription>
              Giao dịch sẽ được đánh dấu xóa mềm (<code>deleted_at</code>) để
              đồng bộ chính xác với Android và các thiết bị khác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              Xác nhận xóa mềm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
