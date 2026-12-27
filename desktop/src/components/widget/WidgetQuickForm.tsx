import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CornerDownLeft,
  ExternalLink,
  Loader2,
  Plus,
  StickyNote,
} from "lucide-react";
import type { AccountRow, CategoryRow } from "@/lib/finance";
import { createTransaction, type TxType } from "@/lib/actions";
import type { DataStorageMode } from "@/lib/queries";
import {
  argbIntToHex,
  getContrastColor,
  parseRawAmount,
} from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import {
  loadWidgetLastAccountId,
  saveWidgetLastAccountId,
  type QuickTxDraft,
} from "@/lib/windowEvents";
import { IvyIcon } from "@/components/IvyIcon";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface WidgetQuickFormProps {
  type: TxType;
  accounts: AccountRow[];
  categories: CategoryRow[];
  storageMode: DataStorageMode;
  focusNonce: number;
  onCancel: () => void;
  onSaved: () => void;
  onOpenFullEditor: (draft: QuickTxDraft) => void;
  onSessionExpired: () => void;
}

export function WidgetQuickForm({
  type,
  accounts,
  categories,
  storageMode,
  focusNonce,
  onCancel,
  onSaved,
  onOpenFullEditor,
  onSessionExpired,
}: WidgetQuickFormProps) {
  const { t } = useI18n();
  const {
    settings: { defaultCurrency },
  } = useSettings();

  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  const [amountRaw, setAmountRaw] = useState("");
  const [toAmountRaw, setToAmountRaw] = useState("");
  const [accountId, setAccountId] = useState<string>(() => {
    const saved = loadWidgetLastAccountId();
    if (saved && accounts.some((a) => a.id === saved)) return saved;
    return accounts[0]?.id ?? "";
  });
  const [toAccountId, setToAccountId] = useState<string>(() => {
    const first = accounts[0]?.id ?? "";
    return accounts.find((a) => a.id !== first)?.id ?? "";
  });
  const [categoryId, setCategoryId] = useState<string>("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
  }, [type]);

  // Keep selected accounts valid when metadata refreshes
  useEffect(() => {
    if (accounts.length === 0) {
      setAccountId("");
      setToAccountId("");
      return;
    }
    setAccountId((prev) => {
      if (prev && accounts.some((a) => a.id === prev)) return prev;
      const saved = loadWidgetLastAccountId();
      if (saved && accounts.some((a) => a.id === saved)) return saved;
      return accounts[0].id;
    });
  }, [accounts]);

  useEffect(() => {
    if (accounts.length < 2) {
      setToAccountId("");
      return;
    }
    setToAccountId((prev) => {
      if (prev && prev !== accountId && accounts.some((a) => a.id === prev)) {
        return prev;
      }
      return accounts.find((a) => a.id !== accountId)?.id ?? "";
    });
  }, [accounts, accountId]);

  // Auto-focus amount input whenever expanded or summoned
  useEffect(() => {
    const id = window.setTimeout(() => {
      amountInputRef.current?.focus();
      amountInputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(id);
  }, [focusNonce, type]);

  // Focus note input when expanded via + Note
  useEffect(() => {
    if (!noteOpen) return;
    const id = window.setTimeout(() => {
      noteInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(id);
  }, [noteOpen]);

  // Esc key collapses form cleanly
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  const fromAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) ?? null,
    [accounts, accountId]
  );
  const toAccount = useMemo(
    () => accounts.find((a) => a.id === toAccountId) ?? null,
    [accounts, toAccountId]
  );

  const fromCurrency = fromAccount?.currency ?? defaultCurrency;
  const toCurrency = toAccount?.currency ?? defaultCurrency;
  const isCrossCurrencyTransfer =
    type === "TRANSFER" &&
    Boolean(fromAccount && toAccount && fromCurrency !== toCurrency);

  function buildDraft(): QuickTxDraft {
    return {
      type,
      amountRaw,
      toAmountRaw: isCrossCurrencyTransfer ? toAmountRaw : undefined,
      accountId,
      toAccountId: type === "TRANSFER" ? toAccountId : undefined,
      categoryId: type === "TRANSFER" ? undefined : categoryId || undefined,
      title: title.trim() || undefined,
    };
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const parsedAmount = parseRawAmount(amountRaw);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(t("widget.invalidAmount"));
      amountInputRef.current?.focus();
      return;
    }

    if (!accountId) {
      setError(t("widget.selectAccountError"));
      return;
    }

    if (type === "TRANSFER") {
      if (accounts.length < 2) {
        setError(t("widget.needTwoAccounts"));
        return;
      }
      if (!toAccountId || toAccountId === accountId) {
        setError(t("widget.sameAccountError"));
        return;
      }
    }

    let parsedToAmount: number | null = null;
    if (isCrossCurrencyTransfer) {
      parsedToAmount = parseRawAmount(toAmountRaw);
      if (!Number.isFinite(parsedToAmount) || parsedToAmount <= 0) {
        setError(t("widget.crossCurrencyRequired"));
        return;
      }
    }

    setSaving(true);
    try {
      const res = await createTransaction(
        {
          type,
          amount: parsedAmount,
          accountId,
          toAccountId: type === "TRANSFER" ? toAccountId : null,
          toAmount: isCrossCurrencyTransfer ? parsedToAmount : null,
          categoryId: type === "TRANSFER" ? null : categoryId || null,
          title: title.trim() || null,
          description: null,
          dateTimeIso: new Date().toISOString(),
          tagIds: [],
        },
        storageMode
      );

      if (!res.ok) {
        if (res.sessionExpired) {
          onSessionExpired();
        }
        setError(res.error ?? t("common.unknownError"));
        return;
      }

      saveWidgetLastAccountId(accountId);
      setAmountRaw("");
      setToAmountRaw("");
      setTitle("");
      setNoteOpen(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.unknownError"));
    } finally {
      setSaving(false);
    }
  }

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-3 py-3.5 text-center">
        <p className="text-xs font-semibold text-foreground">
          {t("widget.noAccountsTitle")}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {t("widget.noAccountsDesc")}
        </p>
        <Button
          type="button"
          size="sm"
          onClick={() => onOpenFullEditor(buildDraft())}
          className="mt-1 h-7 text-xs"
        >
          <ExternalLink className="size-3.5" />
          {t("widget.openMainApp")}
        </Button>
      </div>
    );
  }

  const amountRingClass =
    type === "EXPENSE"
      ? "focus-visible:border-expense focus-visible:ring-expense/20"
      : type === "INCOME"
        ? "focus-visible:border-income focus-visible:ring-income/20"
        : "focus-visible:border-transfer focus-visible:ring-transfer/20";

  const saveButtonClass =
    type === "EXPENSE"
      ? "bg-expense text-expense-foreground hover:bg-expense/90"
      : type === "INCOME"
        ? "bg-income text-income-foreground hover:bg-income/90"
        : "bg-transfer text-transfer-foreground hover:bg-transfer/90";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 px-2.5 pt-2 pb-2.5">
      {/* Hero Amount Input */}
      <div className="relative">
        <AmountInput
          ref={amountInputRef}
          value={amountRaw}
          onValueChange={setAmountRaw}
          placeholder={t("widget.amountPlaceholder")}
          aria-label={t("txModal.amountLabel")}
          className={cn(
            "h-10 rounded-xl bg-muted/40 pr-12 font-mono text-lg font-bold tabular-nums",
            amountRingClass
          )}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-[11px] font-bold text-muted-foreground">
          {fromCurrency}
        </span>
      </div>

      {/* Cross-currency Destination Amount (Transfer only) */}
      {isCrossCurrencyTransfer && (
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/80">
            {t("widget.toAmountLabel", { currency: toCurrency })}
          </span>
          <div className="relative">
            <AmountInput
              value={toAmountRaw}
              onValueChange={setToAmountRaw}
              placeholder={t("widget.amountPlaceholder")}
              className="h-8 rounded-lg bg-muted/40 pr-12 font-mono text-sm font-semibold tabular-nums"
            />
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 font-mono text-[10px] font-semibold text-muted-foreground">
              {toCurrency}
            </span>
          </div>
        </div>
      )}

      {/* Account Pill Wrap (vertical wheel scroll, zero horizontal scrollbar) */}
      <div className="flex flex-col gap-1">
        {type === "TRANSFER" && (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/80">
            {t("widget.fromAccountLabel")}
          </span>
        )}
        <div
          role="radiogroup"
          aria-label={t("widget.accountLabel")}
          className="widget-scroll flex max-h-[58px] flex-wrap gap-1.5 overflow-y-auto pr-0.5"
        >
          {accounts.map((acc) => {
            const selected = acc.id === accountId;
            const bgHex = argbIntToHex(acc.color);
            const fgHex = getContrastColor(bgHex);
            return (
              <button
                key={acc.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setAccountId(acc.id)}
                style={
                  selected
                    ? {
                        backgroundColor: bgHex,
                        color: fgHex,
                        borderColor: bgHex,
                      }
                    : undefined
                }
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all cursor-pointer",
                  selected
                    ? "shadow-xs"
                    : "border-border bg-secondary/40 text-foreground hover:bg-secondary"
                )}
              >
                <IvyIcon name={acc.icon} className="size-3 shrink-0" />
                <span className="max-w-[92px] truncate">{acc.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Destination Account (Transfer) OR Category Pill Wrap (Expense/Income) */}
      {type === "TRANSFER" ? (
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/80">
            {t("widget.toAccountLabel")}
          </span>
          <div
            role="radiogroup"
            aria-label={t("widget.toAccountLabel")}
            className="widget-scroll flex max-h-[58px] flex-wrap gap-1.5 overflow-y-auto pr-0.5"
          >
            {accounts
              .filter((acc) => acc.id !== accountId)
              .map((acc) => {
                const selected = acc.id === toAccountId;
                const bgHex = argbIntToHex(acc.color);
                const fgHex = getContrastColor(bgHex);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setToAccountId(acc.id)}
                    style={
                      selected
                        ? {
                            backgroundColor: bgHex,
                            color: fgHex,
                            borderColor: bgHex,
                          }
                        : undefined
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all cursor-pointer",
                      selected
                        ? "shadow-xs"
                        : "border-border bg-secondary/40 text-foreground hover:bg-secondary"
                    )}
                  >
                    <IvyIcon name={acc.icon} className="size-3 shrink-0" />
                    <span className="max-w-[92px] truncate">{acc.name}</span>
                  </button>
                );
              })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/80">
            {t("widget.categoryLabel")}
          </span>
          <div
            role="radiogroup"
            aria-label={t("widget.categoryLabel")}
            className="widget-scroll flex max-h-[68px] flex-wrap gap-1.5 overflow-y-auto pr-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={categoryId === ""}
              onClick={() => setCategoryId("")}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all cursor-pointer",
                categoryId === ""
                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                  : "border-border bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              {t("widget.noCategory")}
            </button>
            {categories.map((cat) => {
              const selected = cat.id === categoryId;
              const bgHex = argbIntToHex(cat.color);
              const fgHex = getContrastColor(bgHex);
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setCategoryId(cat.id)}
                  style={
                    selected
                      ? {
                          backgroundColor: bgHex,
                          color: fgHex,
                          borderColor: bgHex,
                        }
                      : undefined
                  }
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all cursor-pointer",
                    selected
                      ? "shadow-xs"
                      : "border-border bg-secondary/40 text-foreground hover:bg-secondary"
                  )}
                >
                  <IvyIcon name={cat.icon} className="size-3 shrink-0" />
                  <span className="max-w-[88px] truncate">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Collapsible Short Note */}
      {noteOpen && (
        <Input
          ref={noteInputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("widget.titlePlaceholder")}
          className="h-8 rounded-lg bg-muted/40 text-xs"
        />
      )}

      {error && (
        <p className="rounded-md bg-destructive/10 px-2 py-1 text-[11px] font-medium text-destructive">
          {error}
        </p>
      )}

      {/* Minimal Footer */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          {!noteOpen && (
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground cursor-pointer"
            >
              <Plus className="size-3" />
              <StickyNote className="size-3" />
              <span>{t("widget.addNote")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenFullEditor(buildDraft())}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-primary cursor-pointer"
          >
            <ExternalLink className="size-3" />
            <span>{t("widget.openFullEditor")}</span>
          </button>
        </div>

        <Button
          type="submit"
          size="sm"
          disabled={saving}
          className={cn("h-7 gap-1 rounded-lg px-3 text-xs font-semibold shadow-xs", saveButtonClass)}
        >
          {saving ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <CornerDownLeft className="size-3 opacity-80" />
          )}
          {t("widget.save")}
        </Button>
      </div>
    </form>
  );
}
