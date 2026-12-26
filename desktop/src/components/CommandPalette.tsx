import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Search,
  Plus,
  RefreshCw,
  Eye,
  EyeOff,
  SunMoon,
  Languages,
  LayoutDashboard,
  ListOrdered,
  SlidersHorizontal,
  Settings,
  ArrowDownRight,
  ArrowUpRight,
  ArrowLeftRight,
  CornerDownLeft,
} from "lucide-react";
import type {
  AccountRow,
  CategoryRow,
  TransactionRow,
} from "@/lib/finance";
import {
  argbIntToHex,
  formatDateTimeVi,
  formatDisplayAmount,
  HIDDEN_AMOUNT_MASK,
} from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { useI18n } from "@/lib/i18n";
import type { NavTab } from "@/components/layout/AppShell";
import { IvyColorBadge } from "@/components/IvyIcon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  sublabel?: string;
  shortcut?: string;
  icon: ReactNode;
  trailing?: ReactNode;
  keywords: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  onNavigate: (tab: NavTab) => void;
  onFilterTransactions: (filter: {
    accountId?: string;
    categoryId?: string;
    monthKey?: string;
  }) => void;
  onEditTransaction: (tx: TransactionRow) => void;
  onQuickAdd: () => void;
  onRefresh: () => void;
  onToggleHideBalance: () => void;
  onCycleTheme: () => void;
  onToggleLanguage: () => void;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

export function CommandPalette({
  open,
  onOpenChange,
  accounts,
  categories,
  transactions,
  onNavigate,
  onFilterTransactions,
  onEditTransaction,
  onQuickAdd,
  onRefresh,
  onToggleHideBalance,
  onCycleTheme,
  onToggleLanguage,
}: CommandPaletteProps) {
  const {
    settings: { defaultCurrency, hideBalance },
  } = useSettings();
  const { lang, t } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const items = useMemo<CommandItem[]>(() => {
    const q = normalizeSearch(query);
    const list: CommandItem[] = [];

    const matches = (keywords: string) =>
      !q || normalizeSearch(keywords).includes(q);

    // 1. Quick Actions
    const actionsGroup = t("cmd.groupActions");
    const actionItems: CommandItem[] = [
      {
        id: "act-new-tx",
        group: actionsGroup,
        label: t("cmd.actionNewTx"),
        shortcut: "N",
        icon: <Plus className="size-4 text-income" />,
        keywords: `${t("cmd.actionNewTx")} add new transaction them giao dich tao`,
        onSelect: onQuickAdd,
      },
      {
        id: "act-sync",
        group: actionsGroup,
        label: t("cmd.actionSync"),
        shortcut: "Ctrl+R",
        icon: <RefreshCw className="size-4 text-primary" />,
        keywords: `${t("cmd.actionSync")} sync refresh reload dong bo lam moi`,
        onSelect: onRefresh,
      },
      {
        id: "act-balance",
        group: actionsGroup,
        label: t("cmd.actionToggleBalance"),
        shortcut: "Ctrl+H",
        icon: hideBalance ? (
          <Eye className="size-4 text-warning" />
        ) : (
          <EyeOff className="size-4 text-warning" />
        ),
        keywords: `${t("cmd.actionToggleBalance")} hide show balance an hien so du privacy`,
        onSelect: onToggleHideBalance,
      },
      {
        id: "act-theme",
        group: actionsGroup,
        label: t("cmd.actionCycleTheme"),
        icon: <SunMoon className="size-4 text-transfer" />,
        keywords: `${t("cmd.actionCycleTheme")} theme dark light auto giao dien sang toi`,
        onSelect: onCycleTheme,
      },
      {
        id: "act-lang",
        group: actionsGroup,
        label: t("cmd.actionToggleLang"),
        icon: <Languages className="size-4 text-primary" />,
        keywords: `${t("cmd.actionToggleLang")} language english vietnamese ngon ngu vi en`,
        onSelect: onToggleLanguage,
      },
    ];
    for (const item of actionItems) {
      if (matches(item.keywords)) list.push(item);
    }

    // 2. Navigation
    const navGroup = t("cmd.groupNav");
    const navItems: CommandItem[] = [
      {
        id: "nav-overview",
        group: navGroup,
        label: t("nav.overviewTitle"),
        icon: <LayoutDashboard className="size-4 text-muted-foreground" />,
        keywords: `${t("nav.overview")} ${t("nav.overviewTitle")} dashboard home tong quan`,
        onSelect: () => onNavigate("overview"),
      },
      {
        id: "nav-transactions",
        group: navGroup,
        label: t("nav.transactionsTitle"),
        icon: <ListOrdered className="size-4 text-muted-foreground" />,
        keywords: `${t("nav.transactions")} ${t("nav.transactionsTitle")} history list giao dich`,
        onSelect: () => onNavigate("transactions"),
      },
      {
        id: "nav-manage",
        group: navGroup,
        label: t("nav.manageTitle"),
        icon: <SlidersHorizontal className="size-4 text-muted-foreground" />,
        keywords: `${t("nav.manage")} ${t("nav.manageTitle")} accounts categories budgets quan ly`,
        onSelect: () => onNavigate("manage"),
      },
      {
        id: "nav-settings",
        group: navGroup,
        label: t("nav.settingsTitle"),
        shortcut: "Ctrl+,",
        icon: <Settings className="size-4 text-muted-foreground" />,
        keywords: `${t("nav.settings")} ${t("nav.settingsTitle")} preferences backup cai dat`,
        onSelect: () => onNavigate("settings"),
      },
    ];
    for (const item of navItems) {
      if (matches(item.keywords)) list.push(item);
    }

    // 3. Accounts & Categories
    const accGroup = t("cmd.groupAccounts");
    const matchedAccounts = q ? accounts : accounts.slice(0, 6);
    for (const acc of matchedAccounts) {
      if (matches(`${acc.name} ${acc.currency ?? ""} account vi tai khoan`)) {
        list.push({
          id: `acc-${acc.id}`,
          group: accGroup,
          label: acc.name,
          sublabel: acc.currency ?? defaultCurrency,
          icon: (
            <IvyColorBadge
              colorHex={argbIntToHex(acc.color)}
              icon={acc.icon}
              size="sm"
              fallback="account"
            />
          ),
          keywords: acc.name,
          onSelect: () => onFilterTransactions({ accountId: acc.id }),
        });
      }
    }

    const catGroup = t("cmd.groupCategories");
    const matchedCategories = q ? categories : categories.slice(0, 6);
    for (const cat of matchedCategories) {
      if (matches(`${cat.name} category danh muc`)) {
        list.push({
          id: `cat-${cat.id}`,
          group: catGroup,
          label: cat.name,
          icon: (
            <IvyColorBadge
              colorHex={argbIntToHex(cat.color)}
              icon={cat.icon}
              size="sm"
              fallback="category"
            />
          ),
          keywords: cat.name,
          onSelect: () => onFilterTransactions({ categoryId: cat.id }),
        });
      }
    }

    // 4. Direct Transaction Search (when query >= 2 chars)
    if (q.length >= 2) {
      const txGroup = t("cmd.groupTransactions");
      let count = 0;
      for (const tx of transactions) {
        if (count >= 6) break;
        const cat = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
        const acc = accountMap.get(tx.account_id);
        const haystack = `${tx.title ?? ""} ${tx.description ?? ""} ${
          cat?.name ?? ""
        } ${acc?.name ?? ""} ${String(tx.amount)}`;
        if (normalizeSearch(haystack).includes(q)) {
          count++;
          const amt = Number(tx.amount) || 0;
          list.push({
            id: `tx-${tx.id}`,
            group: txGroup,
            label: tx.title || cat?.name || tx.type,
            sublabel: formatDateTimeVi(tx.date_time, lang),
            icon:
              tx.type === "INCOME" ? (
                <ArrowDownRight className="size-4 text-income" />
              ) : tx.type === "EXPENSE" ? (
                <ArrowUpRight className="size-4 text-expense" />
              ) : (
                <ArrowLeftRight className="size-4 text-transfer" />
              ),
            trailing: (
              <span
                className={cn(
                  "font-mono text-xs font-bold tabular-nums",
                  tx.type === "INCOME"
                    ? "text-income"
                    : tx.type === "EXPENSE"
                      ? "text-expense"
                      : "text-transfer"
                )}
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
                      false,
                      lang
                    )}`}
              </span>
            ),
            keywords: haystack,
            onSelect: () => onEditTransaction(tx),
          });
        }
      }
    }

    return list;
  }, [
    query,
    accounts,
    categories,
    transactions,
    accountMap,
    categoryMap,
    defaultCurrency,
    hideBalance,
    lang,
    t,
    onQuickAdd,
    onRefresh,
    onToggleHideBalance,
    onCycleTheme,
    onToggleLanguage,
    onNavigate,
    onFilterTransactions,
    onEditTransaction,
  ]);

  const safeActiveIndex =
    items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-cmd-index="${safeActiveIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex]);

  function executeItem(item: CommandItem) {
    onOpenChange(false);
    item.onSelect();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIndex((prev) => (prev + 1) % items.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = items[safeActiveIndex];
      if (target) executeItem(target);
    }
  }

  const groupedSections = useMemo(() => {
    const groups: { name: string; entries: { item: CommandItem; index: number }[] }[] = [];
    const map = new Map<string, { name: string; entries: { item: CommandItem; index: number }[] }>();
    items.forEach((item, index) => {
      let group = map.get(item.group);
      if (!group) {
        group = { name: item.group, entries: [] };
        map.set(item.group, group);
        groups.push(group);
      }
      group.entries.push({ item, index });
    });
    return groups;
  }, [items]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-xl p-0 overflow-hidden gap-0 top-[20%] translate-y-0"
      >
        <DialogTitle className="sr-only">{t("shell.quickSearch")}</DialogTitle>
        <DialogDescription className="sr-only">
          {t("cmd.placeholder")}
        </DialogDescription>

        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="size-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("cmd.placeholder")}
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
          />
          <kbd className="rounded-md border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground shrink-0">
            Esc
          </kbd>
        </div>

        {/* Results List */}
        <div
          ref={listRef}
          className="max-h-[380px] overflow-y-auto p-2 space-y-2"
        >
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              {t("cmd.empty")}
            </div>
          ) : (
            groupedSections.map((section) => (
              <div key={section.name} className="space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {section.name}
                </div>
                {section.entries.map(({ item, index }) => {
                  const selected = index === safeActiveIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-cmd-index={index}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => executeItem(item)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors cursor-pointer",
                        selected
                          ? "bg-primary/12 text-foreground"
                          : "text-foreground/90 hover:bg-secondary/70"
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="flex size-6 items-center justify-center shrink-0">
                          {item.icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-xs sm:text-sm">
                            {item.label}
                          </span>
                          {item.sublabel && (
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {item.sublabel}
                            </span>
                          )}
                        </span>
                      </span>

                      <span className="flex items-center gap-2 shrink-0">
                        {item.trailing}
                        {item.shortcut && (
                          <kbd className="rounded-md border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                            {item.shortcut}
                          </kbd>
                        )}
                        {selected && !item.trailing && !item.shortcut && (
                          <CornerDownLeft className="size-3.5 text-primary" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex flex-wrap items-center gap-4 border-t border-border bg-secondary/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[10px]">
              ↑↓
            </kbd>
            {t("cmd.hintNavigate")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[10px]">
              ↵
            </kbd>
            {t("cmd.hintSelect")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[10px]">
              Esc
            </kbd>
            {t("cmd.hintClose")}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
