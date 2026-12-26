import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  ListOrdered,
  SlidersHorizontal,
  Settings,
  LogOut,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  Eye,
  EyeOff,
  Plus,
  HardDrive,
  Cloud,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { IvyIcon } from "@/components/IvyIcon";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import type { ThemeMode } from "@/lib/settings";
import type { DataStorageMode } from "@/lib/queries";

export type NavTab = "overview" | "transactions" | "manage" | "settings";

const SIDEBAR_STORAGE_KEY = "ivy-desktop-sidebar-collapsed";

const NAV_ITEMS: {
  id: NavTab;
  labelKey: TranslationKey;
  pageTitleKey: TranslationKey;
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: "overview",
    labelKey: "nav.overview",
    pageTitleKey: "nav.overviewTitle",
    icon: LayoutDashboard,
  },
  {
    id: "transactions",
    labelKey: "nav.transactions",
    pageTitleKey: "nav.transactionsTitle",
    icon: ListOrdered,
  },
  {
    id: "manage",
    labelKey: "nav.manage",
    pageTitleKey: "nav.manageTitle",
    icon: SlidersHorizontal,
  },
  {
    id: "settings",
    labelKey: "nav.settings",
    pageTitleKey: "nav.settingsTitle",
    icon: Settings,
  },
];

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  storageMode: DataStorageMode;
  userEmail: string;
  displayName?: string;
  subtitle?: string;
  theme: ThemeMode;
  onCycleTheme: () => void;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  onQuickAdd: () => void;
  onOpenCommandPalette: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

/**
 * Primary desktop application shell with collapsible sidebar and sticky utility topbar.
 */
export function AppShell({
  activeTab,
  onTabChange,
  storageMode,
  userEmail,
  displayName,
  subtitle,
  theme,
  onCycleTheme,
  hideBalance,
  onToggleHideBalance,
  refreshing,
  onRefresh,
  onQuickAdd,
  onOpenCommandPalette,
  onSignOut,
  children,
}: AppShellProps) {
  const { t } = useI18n();
  const [userCollapsed, setUserCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [isCompactViewport, setIsCompactViewport] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(max-width: 1023px)").matches;
  });
  const [compactOverride, setCompactOverride] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const handleChange = (event: MediaQueryListEvent) => {
      setIsCompactViewport(event.matches);
      setCompactOverride(null);
    };
    setIsCompactViewport(mq.matches);
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, userCollapsed ? "1" : "0");
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }, [userCollapsed]);

  const collapsed = isCompactViewport ? (compactOverride ?? true) : userCollapsed;
  const setCollapsed = (next: boolean) => {
    if (isCompactViewport) {
      setCompactOverride(next);
    } else {
      setUserCollapsed(next);
    }
  };

  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const themeTitle =
    theme === "light"
      ? t("shell.themeLight")
      : theme === "dark"
        ? t("shell.themeDark")
        : t("shell.themeAuto");

  const refreshTitle =
    storageMode === "cloud"
      ? t("shell.refreshCloud")
      : t("shell.refreshLocal");

  return (
    <TooltipProvider>
      <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
        {/* Collapsible Desktop Sidebar */}
        <aside
          className={cn(
            "flex h-full min-h-0 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
            collapsed ? "w-[68px]" : "w-[240px]"
          )}
        >
          {/* Brand Header */}
          <div
            className={cn(
              "flex h-14 items-center border-b border-sidebar-border px-3",
              collapsed ? "justify-center" : "justify-between"
            )}
          >
            <button
              type="button"
              onClick={() => onTabChange("overview")}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-income text-primary-foreground shadow-xs">
                <IvyIcon name="account" className="size-5" fallback="account" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold tracking-tight text-foreground">
                    My Ivy Wallet
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    Desktop PC
                  </div>
                </div>
              )}
            </button>

            {!collapsed && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setCollapsed(true)}
                    aria-label={t("shell.collapseSidebar")}
                  >
                    <PanelLeftClose className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {t("shell.collapseSidebar")}
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          {/* Primary Quick Add CTA */}
          <div className="p-3">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="income"
                    size="icon"
                    onClick={onQuickAdd}
                    className="w-full"
                    aria-label={t("shell.addTransactionTooltip")}
                  >
                    <Plus className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {t("shell.addTransactionTooltip")}
                </TooltipContent>
              </Tooltip>
            ) : (
              <Button
                type="button"
                variant="income"
                onClick={onQuickAdd}
                className="w-full justify-between px-3.5"
              >
                <span className="inline-flex items-center gap-2">
                  <Plus className="size-4" />
                  <span>{t("shell.addTransaction")}</span>
                </span>
                <kbd className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                  N
                </kbd>
              </Button>
            )}
          </div>

          {/* Primary Navigation */}
          <nav className="flex-1 min-h-0 space-y-1 px-2.5 py-1 overflow-y-auto">
            {NAV_ITEMS.map(({ id, labelKey, icon: Icon }) => {
              const label = t(labelKey);
              const active = activeTab === id;
              const navButton = (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    collapsed && "justify-center px-0",
                    active
                      ? "bg-primary/15 text-primary border border-primary/25 shadow-2xs"
                      : "border border-transparent text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  {!collapsed && <span className="truncate">{label}</span>}
                </button>
              );

              if (collapsed) {
                return (
                  <Tooltip key={id}>
                    <TooltipTrigger asChild>{navButton}</TooltipTrigger>
                    <TooltipContent side="right">{label}</TooltipContent>
                  </Tooltip>
                );
              }

              return navButton;
            })}
          </nav>

          {/* Sidebar Footer: Storage Status & Expand Toggle */}
          <div className="mt-auto shrink-0 border-t border-sidebar-border p-2.5 space-y-1.5">
            {!collapsed ? (
              <>
                <button
                  type="button"
                  onClick={() => onTabChange("settings")}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-card/80 px-3 py-2 text-left transition-colors hover:border-primary/40 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {storageMode === "cloud" ? (
                        <Cloud className="size-3.5 shrink-0 text-income" />
                      ) : (
                        <HardDrive className="size-3.5 shrink-0 text-primary" />
                      )}
                      <span className="truncate text-xs font-semibold text-foreground">
                        {displayName?.trim() ||
                          (storageMode === "cloud"
                            ? userEmail
                            : t("shell.offlineLocal"))}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {storageMode === "cloud"
                        ? t("shell.cloudSyncLabel")
                        : t("shell.localIndexedDb")}
                    </p>
                  </div>
                  <Badge
                    variant={storageMode === "cloud" ? "income" : "default"}
                  >
                    {storageMode === "cloud"
                      ? t("shell.badgeCloud")
                      : t("shell.badgeLocal")}
                  </Badge>
                </button>

                {storageMode === "cloud" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onSignOut}
                    className="w-full justify-center text-muted-foreground hover:border-destructive/50 hover:text-destructive"
                  >
                    <LogOut className="size-3.5" />
                    <span>{t("shell.signOut")}</span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onTabChange("settings")}
                    className="w-full justify-center border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
                  >
                    <Cloud className="size-3.5" />
                    <span>{t("shell.connectCloud")}</span>
                  </Button>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onTabChange("settings")}
                      aria-label={
                        storageMode === "cloud"
                          ? t("shell.cloudSyncLabel")
                          : t("shell.offlineLocal")
                      }
                    >
                      {storageMode === "cloud" ? (
                        <Cloud className="size-4 text-income" />
                      ) : (
                        <HardDrive className="size-4 text-primary" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {storageMode === "cloud"
                      ? `Cloud: ${displayName?.trim() || userEmail}`
                      : t("shell.offlineSettingsTooltip")}
                  </TooltipContent>
                </Tooltip>

                {storageMode === "cloud" && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={onSignOut}
                        className="hover:text-destructive"
                        aria-label={t("shell.signOut")}
                      >
                        <LogOut className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      {t("shell.signOutTooltip")}
                    </TooltipContent>
                  </Tooltip>
                )}

                <Separator />

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setCollapsed(false)}
                      aria-label={t("shell.expandSidebar")}
                    >
                      <PanelLeftOpen className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {t("shell.expandSidebar")}
                  </TooltipContent>
                </Tooltip>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
          {/* Sticky Utility Topbar */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-2 sm:gap-4 border-b border-border bg-card/90 px-3.5 sm:px-6 backdrop-blur-sm">
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-foreground">
                {t(currentNav.pageTitleKey)}
              </h1>
              {subtitle && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-border bg-secondary/60 hover:bg-secondary px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer mr-1"
              >
                <Search className="size-3.5 shrink-0" />
                <span className="pr-3">{t("shell.quickSearch")}</span>
                <kbd className="rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                  Ctrl K
                </kbd>
              </button>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={onOpenCommandPalette}
                    aria-label={t("shell.quickSearch")}
                    className="sm:hidden"
                  >
                    <Search className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("shell.quickSearch")}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={refreshing}
                    onClick={onRefresh}
                    aria-label={refreshTitle}
                  >
                    <RefreshCw
                      className={cn("size-4", refreshing && "animate-spin")}
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{refreshTitle}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={onToggleHideBalance}
                    aria-label={
                      hideBalance ? t("shell.showBalance") : t("shell.hideBalance")
                    }
                    className={cn(
                      hideBalance &&
                        "border-warning/60 bg-warning/15 text-warning hover:bg-warning/20 hover:text-warning"
                    )}
                  >
                    {hideBalance ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {hideBalance ? t("shell.showBalance") : t("shell.hideBalance")}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={onCycleTheme}
                    aria-label={themeTitle}
                  >
                    {theme === "light" ? (
                      <Sun className="size-4 text-warning" />
                    ) : theme === "dark" ? (
                      <Moon className="size-4 text-primary" />
                    ) : (
                      <Monitor className="size-4 text-transfer" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{themeTitle}</TooltipContent>
              </Tooltip>
            </div>
          </header>

          {/* Scrollable Page Viewport */}
          <main className="flex-1 overflow-y-auto @container/main">
            <div className="mx-auto max-w-7xl px-3.5 py-4 @md/main:px-6 @md/main:py-6">
              {children}
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
