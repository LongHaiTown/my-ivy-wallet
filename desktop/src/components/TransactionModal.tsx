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
import { AmountInput } from "@/components/ui/amount-input";
import { Label } from "@/components/ui/label";
import { parseRawAmount } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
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
  const { t } = useI18n();
  const {
    settings: { defaultCurrency },
  } = useSettings();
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
      const parsedAmount = parseRawAmount(amount);
      const parsedToAmount =
        type === "TRANSFER" && toAmount.trim()
          ? parseRawAmount(toAmount)
          : null;

      const payload = {
        type,
        amount: parsedAmount,
        accountId,
        toAccountId: type === "TRANSFER" ? toAccountId : null,
        toAmount: parsedToAmount,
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
        const msg = res.error ?? t("common.unknownError");
        setError(msg);
        toast.error(msg);
        return;
      }
      await onSaved();
      toast.success(
        editingTx ? t("txModal.updatedToast") : t("txModal.createdToast")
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
        const msg = res.error ?? t("txModal.deleteError");
        setError(msg);
        toast.error(msg);
        return;
      }
      await onSaved();
      toast.success(t("txModal.deletedToast"));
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
              {editingTx ? t("txModal.editTitle") : t("txModal.createTitle")}
            </DialogTitle>
            <DialogDescription>
              {editingTx ? t("txModal.editDesc") : t("txModal.createDesc")}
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
                    label: t("tx.typeExpense"),
                    active: "bg-expense text-expense-foreground shadow-xs",
                  },
                  {
                    id: "INCOME",
                    label: t("tx.typeIncome"),
                    active: "bg-income text-income-foreground shadow-xs",
                  },
                  {
                    id: "TRANSFER",
                    label: t("tx.typeTransfer"),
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
                <Label htmlFor="tx-amount">
                  {t("txModal.amountLabel", { currency: defaultCurrency })}
                </Label>
                <AmountInput
                  id="tx-amount"
                  required
                  autoFocus
                  value={amount}
                  onValueChange={setAmount}
                  placeholder="50,000"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tx-datetime">
                  {t("txModal.dateTimeLabel")}
                </Label>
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
                  {type === "TRANSFER"
                    ? t("txModal.fromAccountLabel")
                    : t("txModal.accountLabel")}
                </Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("txModal.selectAccount")} />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name} ({a.currency ?? defaultCurrency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {type === "TRANSFER" ? (
                <div className="space-y-1.5">
                  <Label>{t("txModal.toAccountLabel")}</Label>
                  <Select value={toAccountId} onValueChange={setToAccountId}>
                    <SelectTrigger>
                      <SelectValue
                        placeholder={t("txModal.selectDestAccount")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name} ({a.currency ?? defaultCurrency})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>{t("txModal.categoryLabel")}</Label>
                  <Select
                    value={categoryId || NO_CATEGORY_VALUE}
                    onValueChange={(v) =>
                      setCategoryId(v === NO_CATEGORY_VALUE ? "" : v)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={t("txModal.noCategoryOption")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CATEGORY_VALUE}>
                        {t("txModal.noCategoryOption")}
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
                  {t("txModal.toAmountLabel")}
                </Label>
                <AmountInput
                  id="tx-to-amount"
                  value={toAmount}
                  onValueChange={setToAmount}
                  placeholder={t("txModal.toAmountPlaceholder")}
                />
              </div>
            )}

            {/* Title & Description */}
            <div className="space-y-1.5">
              <Label htmlFor="tx-title">{t("txModal.titleLabel")}</Label>
              <Input
                id="tx-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("txModal.titlePlaceholder")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-desc">{t("txModal.notesLabel")}</Label>
              <textarea
                id="tx-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("txModal.notesPlaceholder")}
                className="w-full rounded-xl border border-input bg-[var(--bg-input)] px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 resize-none"
              />
            </div>

            {/* Tags */}
            {tags.length > 0 && (
              <div className="space-y-1.5">
                <Label>{t("txModal.tagsLabel")}</Label>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tagItem) => {
                    const active = selectedTags.includes(tagItem.id);
                    return (
                      <button
                        key={tagItem.id}
                        type="button"
                        onClick={() => toggleTag(tagItem.id)}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        #{tagItem.name}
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
                    {t("common.delete")}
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
                  {t("common.close")}
                </Button>
                <Button
                  type="submit"
                  variant="income"
                  size="sm"
                  disabled={saving}
                >
                  {saving && <Loader2 className="size-3.5 animate-spin" />}
                  {editingTx
                    ? t("common.saveChanges")
                    : t("txModal.createButton")}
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
            <AlertDialogTitle>{t("txModal.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("txModal.deleteDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              {t("common.confirmSoftDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
