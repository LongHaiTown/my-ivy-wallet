import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  User,
  Cloud,
  HardDrive,
  Database,
  Download,
  UploadCloud,
  Palette,
  Monitor,
  Sun,
  Moon,
  Sliders,
  Keyboard,
  RotateCcw,
  AlertTriangle,
  Info,
  RefreshCw,
  LogOut,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  Lock,
  Mail,
  X,
} from "lucide-react";
import {
  SUPPORTED_CURRENCIES,
  useSettings,
  type ThemeMode,
} from "@/lib/settings";
import {
  isSupabaseConfigured,
  supabase,
  SUPABASE_URL,
} from "@/lib/supabase";
import {
  fetchAllTableCounts,
  type CloudTableCounts,
  type DataStorageMode,
} from "@/lib/queries";
import { localHasAnyActiveData } from "@/lib/localDb";
import { softDeleteAllUserData } from "@/lib/actions";
import type { Tables } from "@/types/database.types";
import {
  exportAndroidBackupZip,
  exportBackupJson,
  exportTransactionsCsv,
} from "@/lib/export";
import {
  cacheCloudDataToLocal,
  pushLocalDataToCloud,
  type ImportProgress,
} from "@/lib/import";
import { formatDateTimeVi } from "@/lib/format";
import {
  formatFinancialPeriodLabel,
  getFinancialPeriodKey,
} from "@/lib/finance";
import { ImportWizardModal } from "@/components/ImportWizardModal";

interface Props {
  storageMode: DataStorageMode;
  userEmail: string;
  lastSyncedAt: string | null;
  syncing: boolean;
  existingAccounts: Tables<"accounts">[];
  existingCategories: Tables<"categories">[];
  existingTags: Tables<"tags">[];
  initialOpenImport?: boolean;
  onClearInitialOpenImport?: () => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

interface AppInfo {
  version: string;
  os: string;
  arch: string;
}

const TABLE_LABELS: { key: keyof CloudTableCounts; label: string }[] = [
  { key: "transactions", label: "Giao dịch" },
  { key: "accounts", label: "Tài khoản" },
  { key: "categories", label: "Danh mục" },
  { key: "budgets", label: "Ngân sách" },
  { key: "tags", label: "Thẻ (Tags)" },
  { key: "tags_association", label: "Liên kết Tag" },
  { key: "planned_payment_rules", label: "Định kỳ" },
  { key: "loans", label: "Khoản vay" },
  { key: "loan_records", label: "Lịch sử vay" },
  { key: "exchange_rates", label: "Tỷ giá" },
];

function getSupabaseHost(url: string): string {
  if (!url) return "Chưa cấu hình";
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-[var(--text-primary)]">
          {label}
        </div>
        {description && (
          <p className="text-xs text-[var(--text-muted)] mt-0.5">{description}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
          checked ? "bg-[#5C3DF5]" : "bg-[var(--border-strong)]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsView({
  storageMode,
  userEmail,
  lastSyncedAt,
  syncing,
  existingAccounts,
  existingCategories,
  existingTags,
  initialOpenImport,
  onClearInitialOpenImport,
  onRefresh,
  onSignOut,
}: Props) {
  const { settings, updateSettings, resetSettings } = useSettings();

  const [tableCounts, setTableCounts] = useState<CloudTableCounts | null>(null);
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [countsError, setCountsError] = useState<string | null>(null);
  const [hasLocalData, setHasLocalData] = useState(false);

  const [cloudEmail, setCloudEmail] = useState("");
  const [cloudPassword, setCloudPassword] = useState("");
  const [signingInCloud, setSigningInCloud] = useState(false);
  const [syncBusy, setSyncBusy] = useState<"push" | "cache" | null>(null);
  const [syncProgress, setSyncProgress] = useState<ImportProgress | null>(null);

  const [appInfo, setAppInfo] = useState<AppInfo>({
    version: "0.1.0",
    os: "web",
    arch: "browser",
  });

  const [exporting, setExporting] = useState<
    "csv-desktop" | "csv-android" | "json" | "android-zip" | null
  >(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 2-step delete modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAll, setDeletingAll] = useState(false);

  const loadCounts = useCallback(async () => {
    setLoadingCounts(true);
    setCountsError(null);
    try {
      const [counts, localAny] = await Promise.all([
        fetchAllTableCounts(supabase, storageMode),
        localHasAnyActiveData(),
      ]);
      setTableCounts(counts);
      setHasLocalData(localAny);
    } catch (err) {
      setCountsError(
        err instanceof Error ? err.message : "Không thể tải thống kê bảng."
      );
    } finally {
      setLoadingCounts(false);
    }
  }, [storageMode]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts, lastSyncedAt]);

  useEffect(() => {
    if (initialOpenImport) {
      setImportModalOpen(true);
      onClearInitialOpenImport?.();
    }
  }, [initialOpenImport, onClearInitialOpenImport]);

  useEffect(() => {
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      invoke<AppInfo>("get_app_info")
        .then((info) => setAppInfo(info))
        .catch(() => {
          // Keep browser fallback if Tauri command fails
        });
    }
  }, []);

  const currentPeriodHelper = useMemo(() => {
    const key = getFinancialPeriodKey(new Date(), settings.startDayOfMonth);
    return formatFinancialPeriodLabel(key, settings.startDayOfMonth);
  }, [settings.startDayOfMonth]);

  const totalCloudRows = useMemo(() => {
    if (!tableCounts) return 0;
    return Object.values(tableCounts).reduce((sum, n) => sum + n, 0);
  }, [tableCounts]);

  async function handleExport(
    kind: "csv-desktop" | "csv-android" | "json" | "android-zip"
  ) {
    setError(null);
    setNotice(null);
    setExporting(kind);
    try {
      const res =
        kind === "csv-desktop"
          ? await exportTransactionsCsv("desktop")
          : kind === "csv-android"
            ? await exportTransactionsCsv("android")
            : kind === "android-zip"
              ? await exportAndroidBackupZip(settings)
              : await exportBackupJson();
      if (res.saved) {
        setNotice(`Đã lưu file thành công: ${res.path ?? ""}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xuất file thất bại.");
    } finally {
      setExporting(null);
    }
  }

  async function handleSyncNow() {
    setError(null);
    setNotice(null);
    await onRefresh();
    await loadCounts();
  }

  async function handleCloudSignIn(e: FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured) return;
    setError(null);
    setNotice(null);
    setSigningInCloud(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: cloudEmail.trim(),
        password: cloudPassword,
      });
      if (authError) {
        setError(authError.message);
        return;
      }
      setCloudPassword("");
      setNotice("Đã đăng nhập Supabase Cloud Sync thành công.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập Cloud thất bại.");
    } finally {
      setSigningInCloud(false);
    }
  }

  async function handlePushLocalToCloud() {
    setError(null);
    setNotice(null);
    setSyncBusy("push");
    setSyncProgress({ percent: 0, stage: "Đang chuẩn bị đẩy dữ liệu..." });
    try {
      const res = await pushLocalDataToCloud(setSyncProgress);
      if (!res.ok) {
        setError(res.errors[0] ?? "Đẩy dữ liệu Offline lên Cloud thất bại.");
        return;
      }
      await onRefresh();
      await loadCounts();
      setNotice(
        `Đã đẩy dữ liệu Offline lên Supabase Cloud (${res.importedCounts.transactions} giao dịch, ${res.importedCounts.accounts} tài khoản).`
      );
    } finally {
      setSyncBusy(null);
      setSyncProgress(null);
    }
  }

  async function handleCacheCloudToLocal() {
    setError(null);
    setNotice(null);
    setSyncBusy("cache");
    setSyncProgress({ percent: 0, stage: "Đang tải bản sao Cloud..." });
    try {
      const res = await cacheCloudDataToLocal(setSyncProgress);
      if (!res.ok) {
        setError(res.error ?? "Không thể tải bản sao Cloud về Offline.");
        return;
      }
      await loadCounts();
      setNotice(
        `Đã lưu bản sao Cloud (${res.count.toLocaleString("vi-VN")} bản ghi) vào bộ nhớ Offline trên PC.`
      );
    } finally {
      setSyncBusy(null);
      setSyncProgress(null);
    }
  }

  function handleResetLocalSettings() {
    if (
      !window.confirm(
        "Khôi phục toàn bộ cài đặt giao diện và tùy chọn cục bộ trên PC về mặc định? (Dữ liệu tài chính trên Cloud không bị ảnh hưởng.)"
      )
    ) {
      return;
    }
    resetSettings();
    setNotice("Đã khôi phục cài đặt cục bộ trên PC về mặc định.");
  }

  function openDeleteModal() {
    setError(null);
    setDeleteStep(1);
    setDeleteConfirmText("");
    setDeleteModalOpen(true);
  }

  async function handleConfirmDeleteAll() {
    if (deleteConfirmText.trim() !== "DELETE") return;
    setDeletingAll(true);
    setError(null);
    try {
      const res = await softDeleteAllUserData();
      if (!res.ok) {
        setError(res.error ?? "Xóa dữ liệu thất bại.");
        return;
      }
      await onRefresh();
      await loadCounts();
      setDeleteModalOpen(false);
      setNotice(
        storageMode === "cloud"
          ? "Đã xóa mềm toàn bộ dữ liệu trên Cloud (đồng bộ qua deleted_at để Android nhận biết khi Delta Sync)."
          : "Đã xóa mềm toàn bộ dữ liệu Offline cục bộ trên PC."
      );
    } finally {
      setDeletingAll(false);
    }
  }

  const sections = [
    { id: "sec-profile", label: "Hồ sơ & Cloud", icon: User },
    { id: "sec-backup", label: "Sao lưu & Nhập", icon: Database },
    { id: "sec-display", label: "Hiển thị & Tài chính", icon: Palette },
    { id: "sec-desktop", label: "Desktop & Phím tắt", icon: Monitor },
    { id: "sec-danger", label: "Vùng nguy hiểm & App", icon: AlertTriangle },
  ];

  const themeOptions: {
    value: ThemeMode;
    label: string;
    icon: typeof Sun;
  }[] = [
    { value: "light", label: "Sáng", icon: Sun },
    { value: "dark", label: "Tối", icon: Moon },
    { value: "auto", label: "Theo hệ thống", icon: Monitor },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
          Cài đặt ứng dụng
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Cấu hình cá nhân được lưu cục bộ trên PC (<code>localStorage</code>), không làm thay đổi schema Supabase.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#12B880]/35 bg-[#12B880]/10 px-4 py-3 text-xs text-[#12B880] font-medium">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#F53D3D]/35 bg-[#F53D3D]/10 px-4 py-3 text-xs text-[#F56262]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Anchor Navigation (Desktop) */}
        <aside className="hidden lg:block sticky top-20 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1">
          {sections.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-variant)] hover:text-[var(--text-primary)] transition"
            >
              <Icon className="h-4 w-4 text-[#5C3DF5] dark:text-[#9987F5]" />
              <span>{label}</span>
            </a>
          ))}
        </aside>

        {/* Main Settings Sections */}
        <div className="lg:col-span-3 space-y-6">
          {/* 1. Hồ sơ & Đồng bộ Cloud */}
          <section
            id="sec-profile"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#5C3DF5]/15 flex items-center justify-center text-[#5C3DF5] dark:text-[#9987F5]">
                <Cloud className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Hồ sơ & Đồng bộ Cloud
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Thông tin hiển thị, tiền tệ mặc định và trạng thái Supabase
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Tên hiển thị (PC)
                </label>
                <input
                  type="text"
                  value={settings.displayName}
                  onChange={(e) =>
                    updateSettings({ displayName: e.target.value })
                  }
                  placeholder="Ví dụ: LongHaiTown"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[#5C3DF5] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Tiền tệ mặc định
                </label>
                <select
                  value={settings.defaultCurrency}
                  onChange={(e) =>
                    updateSettings({ defaultCurrency: e.target.value })
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.label} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Storage Status & Cloud Sync (Android CloudSyncSection-style) */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    {storageMode === "cloud" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#12B880]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#12B880]">
                        <Cloud className="h-3.5 w-3.5" />
                        Chế độ Supabase Cloud
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5C3DF5]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#7B62F5] dark:text-[#9987F5]">
                        <HardDrive className="h-3.5 w-3.5" />
                        Chế độ Offline (Cục bộ trên PC)
                      </span>
                    )}
                    {tableCounts && (
                      <span className="text-[#12B880] font-semibold">
                        {totalCloudRows.toLocaleString("vi-VN")} bản ghi active
                      </span>
                    )}
                  </div>

                  {storageMode === "cloud" ? (
                    <>
                      <div className="text-[var(--text-muted)] pt-1">
                        Tài khoản:{" "}
                        <span className="font-semibold text-[var(--text-primary)]">
                          {userEmail}
                        </span>
                      </div>
                      <div className="text-[var(--text-muted)]">
                        Supabase Host:{" "}
                        <code className="text-[var(--text-secondary)]">
                          {getSupabaseHost(SUPABASE_URL)}
                        </code>
                      </div>
                    </>
                  ) : (
                    <div className="text-[var(--text-muted)] pt-1">
                      Lưu trữ trong IndexedDB cục bộ — không bắt buộc đăng nhập Supabase.
                    </div>
                  )}

                  <div className="text-[var(--text-muted)]">
                    Làm mới gần nhất:{" "}
                    <span className="font-medium text-[var(--text-secondary)]">
                      {lastSyncedAt
                        ? formatDateTimeVi(lastSyncedAt)
                        : "Chưa tải"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={syncing || loadingCounts || syncBusy !== null}
                    onClick={() => void handleSyncNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C3DF5] hover:bg-[#4B2EE0] px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        syncing || loadingCounts ? "animate-spin" : ""
                      }`}
                    />
                    {storageMode === "cloud" ? "Đồng bộ ngay" : "Tải lại"}
                  </button>

                  {storageMode === "cloud" && (
                    <button
                      type="button"
                      disabled={syncBusy !== null}
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#F53D3D]/50 hover:text-[#F53D3D] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Đăng xuất (về Offline)
                    </button>
                  )}
                </div>
              </div>

              {storageMode === "cloud" ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <button
                    type="button"
                    disabled={syncBusy !== null}
                    onClick={() => void handleCacheCloudToLocal()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#12B880] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
                  >
                    {syncBusy === "cache" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#12B880]" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-[#12B880]" />
                    )}
                    Tải bản sao Cloud về Offline
                  </button>

                  {hasLocalData && (
                    <button
                      type="button"
                      disabled={syncBusy !== null}
                      onClick={() => void handlePushLocalToCloud()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C3DF5]/40 bg-[#5C3DF5]/10 hover:bg-[#5C3DF5]/20 px-3 py-2 text-xs font-bold text-[#7B62F5] dark:text-[#9987F5] transition cursor-pointer disabled:opacity-50"
                    >
                      {syncBusy === "push" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UploadCloud className="h-3.5 w-3.5" />
                      )}
                      Đẩy dữ liệu Offline lên Cloud
                    </button>
                  )}

                  {syncProgress && (
                    <span className="text-xs text-[var(--text-muted)]">
                      {syncProgress.stage} ({syncProgress.percent}%)
                    </span>
                  )}
                </div>
              ) : (
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-3">
                  <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-[#12B880]" />
                    <span>Cloud Sync (Supabase) — Tùy chọn</span>
                  </div>
                  {!isSupabaseConfigured ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      Chưa cấu hình <code>VITE_SUPABASE_URL</code> và{" "}
                      <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> trong{" "}
                      <code>desktop/.env</code>. App hoạt động đầy đủ ở chế độ Offline.
                    </p>
                  ) : (
                    <form
                      onSubmit={handleCloudSignIn}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
                    >
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                          Email Supabase
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <input
                            type="email"
                            required
                            value={cloudEmail}
                            onChange={(e) => setCloudEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                          Mật khẩu
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <input
                            type="password"
                            required
                            value={cloudPassword}
                            onChange={(e) => setCloudPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 py-2 text-xs text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={signingInCloud}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#12B880] hover:bg-[#10A372] px-4 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                      >
                        {signingInCloud && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Đăng nhập Supabase
                      </button>
                    </form>
                  )}
                </div>
              )}

              {countsError ? (
                <p className="text-xs text-[#F56262]">{countsError}</p>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                    Thống kê 10 bảng (
                    {storageMode === "cloud"
                      ? "Supabase Cloud"
                      : "Cục bộ Offline"}
                    )
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {TABLE_LABELS.map(({ key, label }) => (
                      <div
                        key={key}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2"
                      >
                        <div className="text-[10px] text-[var(--text-muted)] truncate">
                          {label}
                        </div>
                        <div className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                          {tableCounts
                            ? tableCounts[key].toLocaleString("vi-VN")
                            : "—"}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. Sao lưu & Nhập dữ liệu */}
          <section
            id="sec-backup"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#12B880]/15 flex items-center justify-center text-[#12B880]">
                <Database className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Sao lưu & Nhập dữ liệu
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Xuất dữ liệu ngay và lộ trình khôi phục tương thích Android Ivy Wallet
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport("json")}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 hover:border-[#5C3DF5] p-4 text-left transition cursor-pointer disabled:opacity-50"
              >
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    Sao lưu Cloud JSON (10 bảng)
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Xuất đầy đủ 10 bảng active từ Supabase ra file <code>.json</code>
                  </p>
                </div>
                {exporting === "json" ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#5C3DF5]" />
                ) : (
                  <Download className="h-5 w-5 shrink-0 text-[#5C3DF5]" />
                )}
              </button>

              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport("android-zip")}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 hover:border-[#12B880] p-4 text-left transition cursor-pointer disabled:opacity-50"
              >
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    Sao lưu chuẩn Android (.zip UTF-16)
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Đóng gói <code>IvyWalletCompleteData</code> để khôi phục lên app Android
                  </p>
                </div>
                {exporting === "android-zip" ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#12B880]" />
                ) : (
                  <Download className="h-5 w-5 shrink-0 text-[#12B880]" />
                )}
              </button>

              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport("csv-desktop")}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 hover:border-[#F57A3D] p-4 text-left transition cursor-pointer disabled:opacity-50"
              >
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    Xuất CSV Excel (11 cột + Tags)
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    UTF-8 BOM mở trực tiếp tiếng Việt trên Excel
                  </p>
                </div>
                {exporting === "csv-desktop" ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#F57A3D]" />
                ) : (
                  <Download className="h-5 w-5 shrink-0 text-[#F57A3D]" />
                )}
              </button>

              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport("csv-android")}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 hover:border-[#3193F5] p-4 text-left transition cursor-pointer disabled:opacity-50"
              >
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    Xuất CSV Ivy Android (15 cột)
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Đúng schema <code>IvyCsvRow</code> để nhập vào Ivy Wallet Android
                  </p>
                </div>
                {exporting === "csv-android" ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#3193F5]" />
                ) : (
                  <Download className="h-5 w-5 shrink-0 text-[#3193F5]" />
                )}
              </button>
            </div>

            <div className="rounded-xl border border-[#12B880]/35 bg-[#12B880]/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-[#12B880]">
                  <UploadCloud className="h-4 w-4" />
                  <span>Nhập / Khôi phục dữ liệu từ file</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Tự nhận diện Backup Ivy (<code>.zip</code> UTF-16, <code>.json</code> Android &amp; Desktop) và CSV Ivy (15/11 cột); có xem trước Dry-run &amp; tự kiểm tra khóa ngoại (FK).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition cursor-pointer shrink-0"
                style={{
                  background: "linear-gradient(135deg, #12B880 0%, #10A372 100%)",
                }}
              >
                <UploadCloud className="h-4 w-4" />
                Mở trình Nhập dữ liệu
              </button>
            </div>
          </section>

          {/* 3. Hiển thị & Quy tắc tài chính */}
          <section
            id="sec-display"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#F57A3D]/15 flex items-center justify-center text-[#F57A3D]">
                <Sliders className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Hiển thị & Quy tắc tài chính
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Đồng bộ các tùy chọn hiển thị & chu kỳ tháng tương tự bản Android
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Giao diện (Theme)
                </label>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
                  {themeOptions.map(({ value, label, icon: Icon }) => {
                    const active = settings.theme === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => updateSettings({ theme: value })}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "bg-[#5C3DF5] text-white shadow-sm"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Ngày bắt đầu tháng tài chính (1–28)
                </label>
                <select
                  value={settings.startDayOfMonth}
                  onChange={(e) =>
                    updateSettings({ startDayOfMonth: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
                >
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                    <option key={day} value={day}>
                      Ngày {day} hàng tháng
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Kỳ hiện tại: <strong className="text-[var(--text-secondary)]">{currentPeriodHelper}</strong>
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <ToggleSwitch
                checked={settings.hideBalance}
                onChange={(next) => updateSettings({ hideBalance: next })}
                label="Ẩn số dư (Hide balance)"
                description="Che toàn bộ số tiền và số dư bằng •••••• (phím tắt Ctrl + H)"
              />
              <ToggleSwitch
                checked={settings.hideIncome}
                onChange={(next) => updateSettings({ hideIncome: next })}
                label="Ẩn thu nhập (Hide income)"
                description="Ẩn thẻ Thu nhập, tỷ lệ tiết kiệm và cột Thu nhập trên biểu đồ Tổng quan"
              />
              <ToggleSwitch
                checked={settings.treatTransfersAsIncomeExpense}
                onChange={(next) =>
                  updateSettings({ treatTransfersAsIncomeExpense: next })
                }
                label="Tính chuyển khoản như Thu / Chi"
                description="Khi bật, giao dịch TRANSFER được cộng vào cả tổng Chi (tài khoản nguồn) và Thu (tài khoản đích)"
              />
            </div>
          </section>

          {/* 4. Ứng dụng Desktop & Phím tắt */}
          <section
            id="sec-desktop"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#3193F5]/15 flex items-center justify-center text-[#3193F5]">
                <Monitor className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Ứng dụng Desktop & Phím tắt
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Hành vi làm mới nền, khay hệ thống và phím tắt thao tác nhanh trên PC
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Tự động làm mới nền
                </label>
                <select
                  value={settings.autoRefreshMinutes}
                  onChange={(e) =>
                    updateSettings({
                      autoRefreshMinutes: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
                >
                  <option value={0}>Tắt (chỉ làm mới thủ công)</option>
                  <option value={5}>Mỗi 5 phút</option>
                  <option value={15}>Mỗi 15 phút</option>
                  <option value={30}>Mỗi 30 phút</option>
                </select>
              </div>

              <div className="sm:pt-5">
                <ToggleSwitch
                  checked={settings.closeToTray}
                  onChange={(next) => updateSettings({ closeToTray: next })}
                  label="Thu nhỏ xuống System Tray khi đóng"
                  description="Khi bật, bấm nút X cửa sổ app PC sẽ ẩn xuống khay hệ thống thay vì thoát hẳn."
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <Keyboard className="h-4 w-4 text-[#5C3DF5] dark:text-[#9987F5]" />
                <span>Phím tắt bàn phím</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {[
                  { key: "N", desc: "Thêm giao dịch mới" },
                  { key: "Ctrl + H", desc: "Ẩn / Hiện số dư" },
                  { key: "Ctrl + R", desc: "Đồng bộ dữ liệu" },
                  { key: "Ctrl + ,", desc: "Mở trang Cài đặt" },
                  { key: "Esc", desc: "Đóng hộp thoại" },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <span className="text-[var(--text-secondary)]">{item.desc}</span>
                    <kbd className="rounded bg-[var(--bg-surface-variant)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)] shrink-0">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs text-[var(--text-muted)]">
                Khôi phục cài đặt chỉ đặt lại tùy chọn cục bộ trên PC, không ảnh hưởng dữ liệu tài chính.
              </p>
              <button
                type="button"
                onClick={handleResetLocalSettings}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] hover:border-[#F57A3D]/60 px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#F57A3D]" />
                Khôi phục cài đặt mặc định
              </button>
            </div>
          </section>

          {/* 5. Vùng nguy hiểm & Thông tin ứng dụng */}
          <section
            id="sec-danger"
            className="rounded-2xl border border-[#F53D3D]/35 bg-[var(--bg-surface)] p-5 space-y-5"
          >
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#F53D3D]/15 flex items-center justify-center text-[#F53D3D]">
                  <ShieldAlert className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#F53D3D]">
                    Vùng nguy hiểm
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {storageMode === "cloud"
                      ? "Xóa mềm toàn bộ 10 bảng dữ liệu trên Supabase Cloud (gắn deleted_at để Android đồng bộ sạch)."
                      : "Xóa mềm toàn bộ 10 bảng dữ liệu Offline cục bộ trên PC."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openDeleteModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F53D3D] hover:bg-[#DC2626] px-4 py-2 text-xs font-bold text-white transition cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {storageMode === "cloud"
                  ? "Xóa toàn bộ dữ liệu trên Cloud"
                  : "Xóa toàn bộ dữ liệu cục bộ"}
              </button>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-[#5C3DF5] dark:text-[#9987F5] shrink-0" />
                <span>
                  <strong className="text-[var(--text-primary)]">
                    My Ivy Wallet Desktop
                  </strong>{" "}
                  v{appInfo.version} ({appInfo.os}/{appInfo.arch}) • Tauri v2 + React 19 + Supabase
                </span>
              </div>
              <span className="font-semibold text-[var(--text-secondary)]">
                Giấy phép GNU GPL v3.0
              </span>
            </div>
          </section>
        </div>
      </div>

      {/* 2-Step Confirmation Modal for Soft-Deleting All Cloud Data */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-[#F53D3D]/40 bg-[var(--bg-surface)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#F53D3D]">
                <AlertTriangle className="h-5 w-5" />
                <h3 className="text-base font-bold">
                  {deleteStep === 1
                    ? "Xác nhận xóa toàn bộ dữ liệu?"
                    : "Bước 2/2 — Xác nhận lần cuối"}
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingAll}
                onClick={() => setDeleteModalOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deleteStep === 1 ? (
              <div className="space-y-4">
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Thao tác này sẽ đánh dấu xóa mềm (<code>deleted_at</code>) toàn bộ giao dịch, tài khoản, danh mục, ngân sách, khoản vay và thẻ{" "}
                  {storageMode === "cloud" ? (
                    <>
                      trên tài khoản Cloud <strong>{userEmail}</strong>
                    </>
                  ) : (
                    <strong>cục bộ trên PC</strong>
                  )}
                  . Bạn nên sao lưu JSON trước khi tiếp tục.
                </p>

                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("json")}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#5C3DF5]/40 bg-[#5C3DF5]/10 hover:bg-[#5C3DF5]/20 px-4 py-2.5 text-xs font-bold text-[#7B62F5] dark:text-[#9987F5] transition cursor-pointer"
                >
                  {exporting === "json" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Sao lưu Backup JSON ngay
                </button>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(false)}
                    className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteStep(2)}
                    className="rounded-xl bg-[#F53D3D] hover:bg-[#DC2626] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Tôi hiểu, tiếp tục
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-[var(--text-secondary)]">
                  Nhập chính xác chữ{" "}
                  <code className="rounded bg-[#F53D3D]/15 px-1.5 py-0.5 font-bold text-[#F53D3D]">
                    DELETE
                  </code>{" "}
                  vào ô bên dưới để xác nhận xóa toàn bộ dữ liệu{" "}
                  {storageMode === "cloud" ? "trên Cloud" : "cục bộ trên PC"}:
                </p>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="Nhập DELETE"
                  className="w-full rounded-xl border border-[#F53D3D]/40 bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#F53D3D] focus:outline-none"
                />

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={deletingAll}
                    onClick={() => setDeleteStep(1)}
                    className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    disabled={deletingAll || deleteConfirmText.trim() !== "DELETE"}
                    onClick={() => void handleConfirmDeleteAll()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F53D3D] hover:bg-[#DC2626] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                  >
                    {deletingAll && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {storageMode === "cloud"
                      ? "Xóa vĩnh viễn khỏi Cloud"
                      : "Xóa toàn bộ dữ liệu cục bộ"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ImportWizardModal
        open={importModalOpen}
        existingAccounts={existingAccounts}
        existingCategories={existingCategories}
        existingTags={existingTags}
        onClose={() => setImportModalOpen(false)}
        onImported={async () => {
          await onRefresh();
          await loadCounts();
          setNotice("Đã nhập dữ liệu và đồng bộ lại toàn bộ số liệu thành công.");
        }}
      />
    </div>
  );
}
