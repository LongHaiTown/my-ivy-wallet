import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Trash2, X } from "lucide-react";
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
import { IvyIcon } from "@/components/IvyIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/ui/amount-input";
import { Label } from "@/components/ui/label";
import {
  argbIntToHex,
  getContrastColor,
  parseRawAmount,
} from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { QuickTxDraft } from "@/lib/windowEvents";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  editingTx: TransactionRow | null;
  initialDraft?: QuickTxDraft | null;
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
  initialDraft,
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
    } else if (initialDraft) {
      setType(initialDraft.type);
      setAmount(initialDraft.amountRaw ?? "");
      setAccountId(
        initialDraft.accountId &&
          accounts.some((a) => a.id === initialDraft.accountId)
          ? initialDraft.accountId
          : accounts[0]?.id ?? ""
      );
      setToAccountId(
        initialDraft.toAccountId &&
          accounts.some((a) => a.id === initialDraft.toAccountId)
          ? initialDraft.toAccountId
          : accounts[1]?.id ?? accounts[0]?.id ?? ""
      );
      setToAmount(initialDraft.toAmountRaw ?? "");
      setCategoryId(initialDraft.categoryId ?? "");
      setTitle(initialDraft.title ?? "");
      setDescription("");
      setDateTimeLocal(toLocalDateTimeInputValue(null));
      setSelectedTags([]);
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
  }, [open, editingTx, initialDraft, initialTagIds, accounts]);

  function toggleTag(id: string) {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  }

  function handleTypeChange(nextType: TxType) {
    setType(nextType);
    if (
      nextType === "TRANSFER" &&
      accountId &&
      toAccountId === accountId &&
      accounts.length > 1
    ) {
      const fallbackDest = accounts.find((a) => a.id !== accountId);
      if (fallbackDest) {
        setToAccountId(fallbackDest.id);
      }
    }
  }

  function handleSelectFromAccount(nextId: string) {
    setAccountId(nextId);
    if (type === "TRANSFER" && nextId === toAccountId && accounts.length > 1) {
      const fallbackDest = accounts.find((a) => a.id !== nextId);
      if (fallbackDest) {
        setToAccountId(fallbackDest.id);
      }
    }
  }

  function handleSelectToAccount(nextId: string) {
    setToAccountId(nextId);
    if (type === "TRANSFER" && nextId === accountId && accounts.length > 1) {
      const fallbackSrc = accounts.find((a) => a.id !== nextId);
      if (fallbackSrc) {
        setAccountId(fallbackSrc.id);
      }
    }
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
      <Sheet
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !saving) onClose();
        }}
      >
        <SheetContent side="right" className="p-0 overflow-hidden gap-0">
          <SheetHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "size-2.5 rounded-full shrink-0",
                  type === "INCOME"
                    ? "bg-income"
                    : type === "EXPENSE"
                      ? "bg-expense"
                      : "bg-primary"
                )}
              />
              <SheetTitle>
                {editingTx ? t("txModal.editTitle") : t("txModal.createTitle")}
              </SheetTitle>
            </div>
            <SheetDescription>
              {editingTx ? t("txModal.editDesc") : t("txModal.createDesc")}
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleSubmit}
            className="flex flex-1 flex-col min-h-0"
          >
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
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
                  onClick={() => handleTypeChange(tab.id)}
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

            {/* Accounts */}
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>
                  {type === "TRANSFER"
                    ? t("txModal.fromAccountLabel")
                    : t("txModal.accountLabel")}
                </Label>
                {accounts.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">
                    {t("overview.noAccountsTitle")}
                  </p>
                ) : (
                  <div
                    role="radiogroup"
                    aria-label={
                      type === "TRANSFER"
                        ? t("txModal.fromAccountLabel")
                        : t("txModal.accountLabel")
                    }
                    className="flex flex-wrap gap-2 max-h-32 overflow-y-auto pr-1"
                  >
                    {accounts.map((acc) => {
                      const selected = acc.id === accountId;
                      const hex = argbIntToHex(acc.color);
                      const contrast = getContrastColor(hex);
                      const accCurrency = acc.currency ?? defaultCurrency;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => handleSelectFromAccount(acc.id)}
                          style={
                            selected
                              ? { backgroundColor: hex, color: contrast }
                              : undefined
                          }
                          className={cn(
                            "inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold border transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
                            selected
                              ? "border-transparent shadow-xs"
                              : "border-border bg-card text-foreground hover:bg-secondary/80 hover:border-foreground/20"
                          )}
                        >
                          <IvyIcon
                            name={acc.icon}
                            className="size-4 shrink-0"
                            fallback="account"
                          />
                          <span className="truncate max-w-[160px]">
                            {acc.name}
                          </span>
                          {accCurrency !== defaultCurrency && (
                            <span
                              className={cn(
                                "text-[10px] font-mono uppercase",
                                selected ? "opacity-80" : "text-muted-foreground"
                              )}
                            >
                              {accCurrency}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {type === "TRANSFER" ? (
                <div className="space-y-2">
                  <Label>{t("txModal.toAccountLabel")}</Label>
                  {accounts.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      {t("overview.noAccountsTitle")}
                    </p>
                  ) : (
                    <div
                      role="radiogroup"
                      aria-label={t("txModal.toAccountLabel")}
                      className="flex flex-wrap gap-2 max-h-32 overflow-y-auto pr-1"
                    >
                      {accounts.map((acc) => {
                        const selected = acc.id === toAccountId;
                        const isSameAsSource =
                          accounts.length > 1 && acc.id === accountId;
                        const hex = argbIntToHex(acc.color);
                        const contrast = getContrastColor(hex);
                        const accCurrency = acc.currency ?? defaultCurrency;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={isSameAsSource}
                            onClick={() => handleSelectToAccount(acc.id)}
                            style={
                              selected
                                ? { backgroundColor: hex, color: contrast }
                                : undefined
                            }
                            className={cn(
                              "inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold border transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
                              isSameAsSource
                                ? "opacity-40 cursor-not-allowed border-border bg-secondary/40 text-muted-foreground"
                                : selected
                                  ? "border-transparent shadow-xs cursor-pointer"
                                  : "border-border bg-card text-foreground hover:bg-secondary/80 hover:border-foreground/20 cursor-pointer"
                            )}
                          >
                            <IvyIcon
                              name={acc.icon}
                              className="size-4 shrink-0"
                              fallback="account"
                            />
                            <span className="truncate max-w-[160px]">
                              {acc.name}
                            </span>
                            {accCurrency !== defaultCurrency && (
                              <span
                                className={cn(
                                  "text-[10px] font-mono uppercase",
                                  selected
                                    ? "opacity-80"
                                    : "text-muted-foreground"
                                )}
                              >
                                {accCurrency}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label>{t("txModal.categoryLabel")}</Label>
                    {categoryId ? (
                      <button
                        type="button"
                        onClick={() => setCategoryId("")}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
                      >
                        <X className="size-3" />
                        {t("txModal.clearCategory")}
                      </button>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        {t("common.uncategorized")}
                      </span>
                    )}
                  </div>
                  {categories.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      {t("manage.noCategoriesTitle")}
                    </p>
                  ) : (
                    <div
                      role="radiogroup"
                      aria-label={t("txModal.categoryLabel")}
                      className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pr-1"
                    >
                      {categories.map((cat) => {
                        const selected = cat.id === categoryId;
                        const hex = argbIntToHex(cat.color);
                        const contrast = getContrastColor(hex);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() =>
                              setCategoryId(selected ? "" : cat.id)
                            }
                            style={
                              selected
                                ? { backgroundColor: hex, color: contrast }
                                : undefined
                            }
                            className={cn(
                              "inline-flex items-center gap-2 rounded-full pl-1.5 pr-3.5 py-1.5 text-xs border transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
                              selected
                                ? "border-transparent font-semibold shadow-xs"
                                : "border-border bg-card text-foreground font-medium hover:bg-secondary/80 hover:border-foreground/20"
                            )}
                          >
                            <span
                              className="inline-flex size-6 items-center justify-center rounded-full shrink-0"
                              style={
                                selected
                                  ? {
                                      backgroundColor:
                                        "color-mix(in srgb, currentColor 16%, transparent)",
                                      color: contrast,
                                    }
                                  : { backgroundColor: hex, color: contrast }
                              }
                            >
                              <IvyIcon
                                name={cat.icon}
                                className="size-3.5"
                                fallback="category"
                              />
                            </span>
                            <span className="truncate max-w-[160px]">
                              {cat.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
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
            </div>

            {/* Sticky Footer Actions */}
            <SheetFooter className="shrink-0 flex-row items-center justify-between sm:justify-between border-t border-border bg-card px-6 py-4">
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
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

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
