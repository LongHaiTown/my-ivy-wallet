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
import type { ThemeMode } from "@/lib/settings";
import type { DataStorageMode } from "@/lib/queries";

export type NavTab = "overview" | "transactions" | "manage" | "settings";

const SIDEBAR_STORAGE_KEY = "ivy-desktop-sidebar-collapsed";

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  pageTitle: string;
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: "overview",
    label: "Tổng quan",
    pageTitle: "Tổng quan tài chính",
    icon: LayoutDashboard,
  },
  {
    id: "transactions",
    label: "Giao dịch",
    pageTitle: "Quản lý Giao dịch",
    icon: ListOrdered,
  },
  {
    id: "manage",
    label: "Quản lý",
    pageTitle: "Tài khoản, Danh mục & Ngân sách",
    icon: SlidersHorizontal,
  },
  {
    id: "settings",
    label: "Cài đặt",
    pageTitle: "Cài đặt ứng dụng",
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
  onSignOut,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }, [collapsed]);

  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const themeTitle =
    theme === "light"
      ? "Giao diện: Sáng (nhấn để chuyển Tối)"
      : theme === "dark"
        ? "Giao diện: Tối (nhấn để chuyển Theo hệ thống)"
        : "Giao diện: Theo hệ thống (nhấn để chuyển Sáng)";

  const refreshTitle =
    storageMode === "cloud"
      ? "Đồng bộ dữ liệu từ Supabase (Ctrl+R)"
      : "Tải lại dữ liệu Offline (Ctrl+R)";

  return (
    <TooltipProvider>
      <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
        {/* Collapsible Desktop Sidebar */}
        <aside
          className={cn(
            "flex h-full shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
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
                    aria-label="Thu gọn thanh bên"
                  >
                    <PanelLeftClose className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Thu gọn thanh bên</TooltipContent>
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
                    aria-label="Thêm giao dịch mới (Phím N)"
                  >
                    <Plus className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  Thêm giao dịch mới (Phím N)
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
                  <span>Thêm giao dịch</span>
                </span>
                <kbd className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                  N
                </kbd>
              </Button>
            )}
          </div>

          {/* Primary Navigation */}
          <nav className="flex-1 space-y-1 px-2.5 py-1 overflow-y-auto">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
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
          <div className="mt-auto border-t border-sidebar-border p-3 space-y-2">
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
                            : "Offline (Cục bộ)")}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {storageMode === "cloud"
                        ? "Supabase Cloud Sync"
                        : "Lưu cục bộ IndexedDB"}
                    </p>
                  </div>
                  <Badge
                    variant={storageMode === "cloud" ? "income" : "default"}
                  >
                    {storageMode === "cloud" ? "Cloud" : "Local"}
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
                    <span>Đăng xuất</span>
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
                    <span>Kết nối Cloud</span>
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
                          ? "Supabase Cloud Sync"
                          : "Offline (Cục bộ)"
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
                      : "Chế độ Offline — Mở Cài đặt"}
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
                        aria-label="Đăng xuất"
                      >
                        <LogOut className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      Đăng xuất khỏi Supabase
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
                      aria-label="Mở rộng thanh bên"
                    >
                      <PanelLeftOpen className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Mở rộng thanh bên</TooltipContent>
                </Tooltip>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
          {/* Sticky Utility Topbar */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-card/90 px-6 backdrop-blur-sm">
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-foreground">
                {currentNav.pageTitle}
              </h1>
              {subtitle && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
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
                      hideBalance ? "Hiện số dư (Ctrl+H)" : "Ẩn số dư (Ctrl+H)"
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
                  {hideBalance ? "Hiện số dư (Ctrl+H)" : "Ẩn số dư (Ctrl+H)"}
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
          <main className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-7xl px-6 py-6">{children}</div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
