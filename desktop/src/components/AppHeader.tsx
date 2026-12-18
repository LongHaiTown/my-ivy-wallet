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
} from "lucide-react";
import { IvyIcon } from "@/components/IvyIcon";
import type { ThemeMode } from "@/lib/settings";
import type { DataStorageMode } from "@/lib/queries";

export type NavTab = "overview" | "transactions" | "manage" | "settings";

interface Props {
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
}

export function AppHeader({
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
}: Props) {
  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "overview", label: "Tổng quan", icon: LayoutDashboard },
    { id: "transactions", label: "Giao dịch", icon: ListOrdered },
    { id: "manage", label: "Quản lý", icon: SlidersHorizontal },
    { id: "settings", label: "Cài đặt", icon: Settings },
  ];

  const themeTitle =
    theme === "light"
      ? "Giao diện: Sáng (nhấn để chuyển Tối)"
      : theme === "dark"
        ? "Giao diện: Tối (nhấn để chuyển Theo hệ thống)"
        : "Giao diện: Theo hệ thống (nhấn để chuyển Sáng)";

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-5 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 min-w-0">
          <button
            type="button"
            onClick={() => onTabChange("overview")}
            className="flex items-center gap-3 shrink-0 cursor-pointer text-left"
          >
            <div
              className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm"
              style={{
                background: "linear-gradient(135deg, #5C3DF5 0%, #12B880 100%)",
              }}
            >
              <IvyIcon name="account" className="h-5 w-5" fallback="account" />
            </div>
            <div className="hidden sm:block">
              <div className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                My Ivy Wallet
              </div>
              {subtitle && (
                <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[260px]">
                  {subtitle}
                </p>
              )}
            </div>
          </button>

          <nav className="flex items-center gap-1">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
                    active
                      ? "bg-[#5C3DF5]/15 text-[#7B62F5] dark:text-[#9987F5] border border-[#5C3DF5]/35"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-variant)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onQuickAdd}
            title="Thêm giao dịch mới (Phím N)"
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer shadow-sm"
            style={{
              background: "linear-gradient(135deg, #12B880 0%, #10A372 100%)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Thêm GD</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title={
              storageMode === "cloud"
                ? "Đồng bộ dữ liệu từ Supabase (Ctrl+R)"
                : "Tải lại dữ liệu Offline (Ctrl+R)"
            }
            className="inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] hover:border-[#5C3DF5]/50 p-2 text-[var(--text-secondary)] transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={onToggleHideBalance}
            title={
              hideBalance
                ? "Hiện số dư (Ctrl+H)"
                : "Ẩn số dư (Ctrl+H)"
            }
            className={`inline-flex items-center justify-center rounded-xl border p-2 transition cursor-pointer ${
              hideBalance
                ? "border-[#F57A3D]/60 bg-[#F57A3D]/15 text-[#F57A3D]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] hover:border-[#5C3DF5]/50 text-[var(--text-secondary)]"
            }`}
          >
            {hideBalance ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            title={themeTitle}
            className="inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] hover:border-[#5C3DF5]/50 p-2 text-[var(--text-secondary)] transition cursor-pointer"
          >
            {theme === "light" ? (
              <Sun className="h-4 w-4 text-[#F5D018]" />
            ) : theme === "dark" ? (
              <Moon className="h-4 w-4 text-[#5C3DF5]" />
            ) : (
              <Monitor className="h-4 w-4 text-[#3193F5]" />
            )}
          </button>

          {storageMode === "local" ? (
            <>
              <button
                type="button"
                onClick={() => onTabChange("settings")}
                title="Đang dùng dữ liệu Offline cục bộ — nhấn để mở Cài đặt"
                className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] hover:border-[#5C3DF5]/50 px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition cursor-pointer"
              >
                <HardDrive className="h-3.5 w-3.5 text-[#5C3DF5] dark:text-[#9987F5]" />
                <span>{displayName?.trim() || "Offline (Cục bộ)"}</span>
              </button>

              <button
                type="button"
                onClick={() => onTabChange("settings")}
                title="Kết nối Supabase Cloud Sync (Tùy chọn)"
                className="flex items-center gap-1.5 rounded-xl border border-[#5C3DF5]/35 bg-[#5C3DF5]/10 hover:bg-[#5C3DF5]/20 px-3 py-2 text-xs font-semibold text-[#7B62F5] dark:text-[#9987F5] transition cursor-pointer"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Kết nối Cloud</span>
              </button>
            </>
          ) : (
            <>
              <span
                title={`Cloud: ${userEmail}`}
                className="hidden lg:inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] pl-1 max-w-[180px] truncate"
              >
                <Cloud className="h-3.5 w-3.5 text-[#12B880] shrink-0" />
                <span className="truncate">
                  {displayName?.trim() || userEmail}
                </span>
              </span>

              <button
                type="button"
                onClick={onSignOut}
                title="Đăng xuất khỏi Supabase (chuyển về chế độ Offline)"
                className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] hover:border-[#F53D3D]/50 hover:text-[#F53D3D] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
