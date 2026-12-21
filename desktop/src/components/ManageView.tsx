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
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AccountWithBalance,
  BudgetProgress,
  CategoryRow,
} from "@/lib/finance";
import {
  argbIntToHex,
  formatDisplayAmount,
  parseRawAmount,
} from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { useI18n } from "@/lib/i18n";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/ui/amount-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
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
import { EmptyState } from "@/components/layout/EmptyState";
import { cn } from "@/lib/utils";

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

interface PendingDelete {
  kind: "account" | "category" | "budget";
  id: string;
  name: string;
}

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
  const { lang, locale, t } = useI18n();
  const [tab, setTab] = useState<TabKey>("accounts");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "json" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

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
    setExporting(kind);
    try {
      const res =
        kind === "csv"
          ? await exportTransactionsCsv()
          : await exportBackupJson();
      if (res.saved) {
        toast.success(
          t("manage.exportSuccess", {
            path: res.path ? `: ${res.path}` : ".",
          })
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("manage.exportError"));
    } finally {
      setExporting(null);
    }
  }

  function openNewAccount() {
    setEditingAccId(undefined);
    setAccName("");
    setAccCurrency(defaultCurrency);
    setAccColor("#12B880");
    setAccIcon("account");
    setAccInclude(true);
    setAccModalOpen(true);
  }

  function openEditAccount(acc: AccountWithBalance) {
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
        toast.error(res.error ?? t("manage.accountSaveError"));
        return;
      }
      await onChanged();
      toast.success(
        editingAccId ? t("manage.accountSaved") : t("manage.accountCreated")
      );
      setAccModalOpen(false);
    } finally {
      setBusy(false);
    }
  }

  function openNewCategory() {
    setEditingCatId(undefined);
    setCatName("");
    setCatColor("#5C3DF5");
    setCatIcon("category");
    setCatModalOpen(true);
  }

  function openEditCategory(cat: CategoryRow) {
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatColor(argbIntToHex(cat.color));
    setCatIcon(cat.icon ?? "category");
    setCatModalOpen(true);
  }

  async function submitCategory(e: FormEvent) {
    e.preventDefault();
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
        toast.error(res.error ?? t("manage.categorySaveError"));
        return;
      }
      await onChanged();
      toast.success(
        editingCatId ? t("manage.categorySaved") : t("manage.categoryCreated")
      );
      setCatModalOpen(false);
    } finally {
      setBusy(false);
    }
  }

  function openNewBudget() {
    setEditingBudId(undefined);
    setBudName("");
    setBudAmount("");
    setBudCatIds([]);
    setBudAccIds([]);
    setBudModalOpen(true);
  }

  function openEditBudget(bp: BudgetProgress) {
    setEditingBudId(bp.budget.id);
    setBudName(bp.budget.name);
    setBudAmount(String(bp.budget.amount));
    setBudCatIds(bp.budget.category_ids ?? []);
    setBudAccIds(bp.budget.account_ids ?? []);
    setBudModalOpen(true);
  }

  async function submitBudget(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await saveBudget({
        id: editingBudId,
        name: budName,
        amount: parseRawAmount(budAmount),
        categoryIds: budCatIds,
        accountIds: budAccIds,
        orderId: budgetsProgress.length,
      });
      if (!res.ok) {
        toast.error(res.error ?? t("manage.budgetSaveError"));
        return;
      }
      await onChanged();
      toast.success(
        editingBudId ? t("manage.budgetSaved") : t("manage.budgetCreated")
      );
      setBudModalOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function executePendingDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      const res =
        pendingDelete.kind === "account"
          ? await softDeleteAccount(pendingDelete.id)
          : pendingDelete.kind === "category"
            ? await softDeleteCategory(pendingDelete.id)
            : await softDeleteBudget(pendingDelete.id);

      if (!res.ok) {
        toast.error(res.error ?? t("manage.deleteError"));
        return;
      }
      await onChanged();
      toast.success(t("manage.deletedToast", { name: pendingDelete.name }));
      setPendingDelete(null);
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
    <div className="space-y-6 animate-in fade-in-0 duration-200">
      {/* Header + Native Export buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            {t("manage.header")}
          </h2>
          <p className="text-xs text-muted-foreground">{t("manage.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting !== null}
            onClick={() => void handleExport("csv")}
          >
            {exporting === "csv" ? (
              <Loader2 className="size-3.5 animate-spin text-income" />
            ) : (
              <Download className="size-3.5 text-income" />
            )}
            {t("manage.exportCsv")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting !== null}
            onClick={() => void handleExport("json")}
          >
            {exporting === "json" ? (
              <Loader2 className="size-3.5 animate-spin text-primary" />
            ) : (
              <Download className="size-3.5 text-primary" />
            )}
            {t("manage.exportJson")}
          </Button>
          {onOpenSettings && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenSettings}
            >
              <Settings className="size-3.5 text-primary" />
              {t("manage.openSettings")}
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as TabKey)}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <TabsList>
            <TabsTrigger value="accounts">
              <Wallet className="size-3.5" />
              {t("manage.tabAccounts", { count: accounts.length })}
            </TabsTrigger>
            <TabsTrigger value="categories">
              <Tags className="size-3.5" />
              {t("manage.tabCategories", { count: categories.length })}
            </TabsTrigger>
            <TabsTrigger value="budgets">
              <Target className="size-3.5" />
              {t("manage.tabBudgets", { count: budgetsProgress.length })}
            </TabsTrigger>
          </TabsList>

          <Button
            type="button"
            variant="income"
            size="sm"
            onClick={() => {
              if (tab === "accounts") openNewAccount();
              else if (tab === "categories") openNewCategory();
              else openNewBudget();
            }}
          >
            <Plus className="size-3.5" />
            {tab === "accounts"
              ? t("manage.addAccount")
              : tab === "categories"
                ? t("manage.addCategory")
                : t("manage.addBudget")}
          </Button>
        </div>

        {/* TAB 1: ACCOUNTS */}
        <TabsContent value="accounts">
          {accounts.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title={t("manage.noAccountsTitle")}
              description={t("manage.noAccountsDesc")}
              action={
                <Button
                  type="button"
                  variant="income"
                  size="sm"
                  onClick={openNewAccount}
                >
                  <Plus className="size-3.5" />
                  {t("manage.addFirstAccount")}
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {accounts.map((acc) => (
                <Card key={acc.id}>
                  <CardContent className="p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <IvyColorBadge
                          colorHex={argbIntToHex(acc.color)}
                          icon={acc.icon}
                          size="md"
                          fallback="account"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-foreground truncate">
                            {acc.name}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {acc.currency ?? defaultCurrency} •{" "}
                            {acc.include_in_balance
                              ? t("manage.includedInBalance")
                              : t("manage.savingWallet")}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openEditAccount(acc)}
                          aria-label={`${t("common.edit")} ${acc.name}`}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={busy}
                          onClick={() =>
                            setPendingDelete({
                              kind: "account",
                              id: acc.id,
                              name: acc.name,
                            })
                          }
                          className="hover:bg-destructive/15 hover:text-destructive"
                          aria-label={`${t("common.delete")} ${acc.name}`}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                    <div className="font-mono text-xl font-extrabold tabular-nums text-foreground">
                      {formatDisplayAmount(
                        acc.balance,
                        acc.currency || defaultCurrency,
                        hideBalance,
                        lang
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: CATEGORIES */}
        <TabsContent value="categories">
          {categories.length === 0 ? (
            <EmptyState
              icon={Tags}
              title={t("manage.noCategoriesTitle")}
              description={t("manage.noCategoriesDesc")}
              action={
                <Button
                  type="button"
                  variant="income"
                  size="sm"
                  onClick={openNewCategory}
                >
                  <Plus className="size-3.5" />
                  {t("manage.addFirstCategory")}
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {categories.map((cat) => (
                <Card key={cat.id}>
                  <CardContent className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <IvyColorBadge
                        colorHex={argbIntToHex(cat.color)}
                        icon={cat.icon}
                        size="md"
                        fallback="category"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground truncate">
                          {cat.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                          {t("common.transactionsCount", {
                            count: (categoryUsage[cat.id] ?? 0).toLocaleString(
                              locale
                            ),
                          })}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEditCategory(cat)}
                        aria-label={`${t("common.edit")} ${cat.name}`}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={busy}
                        onClick={() =>
                          setPendingDelete({
                            kind: "category",
                            id: cat.id,
                            name: cat.name,
                          })
                        }
                        className="hover:bg-destructive/15 hover:text-destructive"
                        aria-label={`${t("common.delete")} ${cat.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: BUDGETS */}
        <TabsContent value="budgets">
          {budgetsProgress.length === 0 ? (
            <EmptyState
              icon={Target}
              title={t("manage.noBudgetsTitle")}
              description={t("manage.noBudgetsDesc")}
              action={
                <Button
                  type="button"
                  variant="income"
                  size="sm"
                  onClick={openNewBudget}
                >
                  <Plus className="size-3.5" />
                  {t("manage.addFirstBudget")}
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {budgetsProgress.map((bp) => {
                const { budget, spent, percent } = bp;
                const over = percent > 100;
                return (
                  <Card key={budget.id}>
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-foreground">
                            {budget.name}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {activeMonthLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => openEditBudget(bp)}
                            aria-label={`${t("common.edit")} ${budget.name}`}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={busy}
                            onClick={() =>
                              setPendingDelete({
                                kind: "budget",
                                id: budget.id,
                                name: budget.name,
                              })
                            }
                            className="hover:bg-destructive/15 hover:text-destructive"
                            aria-label={`${t("common.delete")} ${budget.name}`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-mono tabular-nums">
                          <span className="text-muted-foreground font-sans">
                            {t("overview.spent")}{" "}
                            <strong className="font-mono text-foreground">
                              {formatDisplayAmount(
                                spent,
                                defaultCurrency,
                                hideBalance,
                                lang
                              )}
                            </strong>
                          </span>
                          <span
                            className={cn(
                              "font-bold",
                              over ? "text-expense" : "text-income"
                            )}
                          >
                            {percent}% /{" "}
                            {formatDisplayAmount(
                              Number(budget.amount),
                              defaultCurrency,
                              hideBalance,
                              lang
                            )}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-secondary overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-300",
                              over ? "bg-expense" : "bg-income"
                            )}
                            style={{ width: `${Math.min(100, percent)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(budget.category_ids ?? []).length === 0 ? (
                          <span className="text-[11px] text-muted-foreground">
                            {t("manage.allCategoriesScope")}
                          </span>
                        ) : (
                          (budget.category_ids ?? []).map((cid) => {
                            const c = categoryMap.get(cid);
                            return (
                              <Badge key={cid} variant="secondary">
                                {c?.name ?? cid.slice(0, 6)}
                              </Badge>
                            );
                          })
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ACCOUNT DIALOG */}
      <Dialog
        open={accModalOpen}
        onOpenChange={(next) => {
          if (!next && !busy) setAccModalOpen(false);
        }}
      >
        <DialogContent className="max-w-lg max-h-[86vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <IvyColorBadge
                colorHex={accColor}
                icon={accIcon}
                size="md"
                fallback="account"
              />
              <DialogTitle>
                {editingAccId
                  ? t("manage.editAccountTitle")
                  : t("manage.newAccountTitle")}
              </DialogTitle>
            </div>
          </DialogHeader>

          <form onSubmit={submitAccount} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="acc-name">{t("manage.accountNameLabel")}</Label>
              <Input
                id="acc-name"
                type="text"
                required
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="acc-currency">{t("manage.currencyLabel")}</Label>
                <Input
                  id="acc-currency"
                  type="text"
                  value={accCurrency}
                  onChange={(e) => setAccCurrency(e.target.value)}
                  className="uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-color">{t("manage.customColorLabel")}</Label>
                <input
                  id="acc-color"
                  type="color"
                  value={accColor}
                  onChange={(e) => setAccColor(e.target.value)}
                  className="h-9 w-full rounded-xl border border-input bg-[var(--bg-input)] p-1 cursor-pointer"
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
                  className={cn(
                    "size-7 rounded-full cursor-pointer transition",
                    accColor.toLowerCase() === p.hex.toLowerCase() &&
                      "ring-2 ring-offset-2 ring-offset-card ring-primary"
                  )}
                  style={{ backgroundColor: p.hex }}
                />
              ))}
            </div>

            {/* Android Icon Picker */}
            <div className="space-y-1.5">
              <Label>{t("manage.iconPickerLabel", { icon: accIcon })}</Label>
              <div className="grid grid-cols-8 gap-1.5 max-h-36 overflow-y-auto rounded-xl border border-border bg-[var(--bg-input)] p-2">
                {IVY_ICON_NAMES.map((iconName) => (
                  <button
                    key={iconName}
                    type="button"
                    title={iconName}
                    onClick={() => setAccIcon(iconName)}
                    className={cn(
                      "size-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors",
                      accIcon === iconName
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <IvyIcon name={iconName} className="size-5" />
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={accInclude}
                onChange={(e) => setAccInclude(e.target.checked)}
                className="size-4 accent-primary"
              />
              <span>{t("manage.includeInBalanceCheckbox")}</span>
            </label>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setAccModalOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="income" size="sm" disabled={busy}>
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                {t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* CATEGORY DIALOG */}
      <Dialog
        open={catModalOpen}
        onOpenChange={(next) => {
          if (!next && !busy) setCatModalOpen(false);
        }}
      >
        <DialogContent className="max-w-lg max-h-[86vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <IvyColorBadge
                colorHex={catColor}
                icon={catIcon}
                size="md"
                fallback="category"
              />
              <DialogTitle>
                {editingCatId
                  ? t("manage.editCategoryTitle")
                  : t("manage.newCategoryTitle")}
              </DialogTitle>
            </div>
          </DialogHeader>

          <form onSubmit={submitCategory} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">{t("manage.categoryNameLabel")}</Label>
              <Input
                id="cat-name"
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-color">{t("manage.displayColorLabel")}</Label>
              <div className="flex items-center gap-3">
                <input
                  id="cat-color"
                  type="color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  className="h-9 w-16 rounded-xl border border-input bg-[var(--bg-input)] p-1 cursor-pointer"
                />
                <div className="flex flex-wrap gap-2">
                  {IVY_COLOR_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      type="button"
                      title={p.name}
                      onClick={() => setCatColor(p.hex)}
                      className={cn(
                        "size-7 rounded-full cursor-pointer transition",
                        catColor.toLowerCase() === p.hex.toLowerCase() &&
                          "ring-2 ring-offset-2 ring-offset-card ring-primary"
                      )}
                      style={{ backgroundColor: p.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Android Icon Picker */}
            <div className="space-y-1.5">
              <Label>{t("manage.iconPickerLabel", { icon: catIcon })}</Label>
              <div className="grid grid-cols-8 gap-1.5 max-h-40 overflow-y-auto rounded-xl border border-border bg-[var(--bg-input)] p-2">
                {IVY_ICON_NAMES.map((iconName) => (
                  <button
                    key={iconName}
                    type="button"
                    title={iconName}
                    onClick={() => setCatIcon(iconName)}
                    className={cn(
                      "size-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors",
                      catIcon === iconName
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <IvyIcon name={iconName} className="size-5" />
                  </button>
                ))}
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setCatModalOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="income" size="sm" disabled={busy}>
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                {t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* BUDGET DIALOG */}
      <Dialog
        open={budModalOpen}
        onOpenChange={(next) => {
          if (!next && !busy) setBudModalOpen(false);
        }}
      >
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingBudId
                ? t("manage.editBudgetTitle")
                : t("manage.newBudgetTitle")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={submitBudget} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bud-name">{t("manage.budgetNameLabel")}</Label>
                <Input
                  id="bud-name"
                  type="text"
                  required
                  value={budName}
                  onChange={(e) => setBudName(e.target.value)}
                  placeholder={t("manage.budgetNamePlaceholder")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bud-amount">
                  {t("manage.budgetAmountLabel", { currency: defaultCurrency })}
                </Label>
                <AmountInput
                  id="bud-amount"
                  required
                  value={budAmount}
                  onValueChange={setBudAmount}
                  placeholder="5,000,000"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t("manage.budgetCategoriesLabel")}</Label>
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
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer",
                        active
                          ? "border-income bg-income/15 text-income"
                          : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t("manage.budgetAccountsLabel")}</Label>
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
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer",
                        active
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {a.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setBudModalOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="income" size="sm" disabled={busy}>
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                {t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* SOFT DELETE CONFIRMATION ALERT DIALOG */}
      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next && !busy) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingDelete &&
                t("manage.deleteTitle", {
                  kind:
                    pendingDelete.kind === "account"
                      ? t("manage.kindAccount")
                      : pendingDelete.kind === "category"
                        ? t("manage.kindCategory")
                        : t("manage.kindBudget"),
                  name: pendingDelete.name,
                })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.kind === "account"
                ? t("manage.deleteAccountDesc")
                : t("manage.deleteOtherDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void executePendingDelete();
              }}
            >
              {busy && <Loader2 className="size-3.5 animate-spin" />}
              {t("common.confirmSoftDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
