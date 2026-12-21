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
  ShieldAlert,
  Lock,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

function SettingToggleRow({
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
    <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-secondary/40 px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-foreground">{label}</div>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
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
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  // 2-step delete AlertDialog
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
          // Keep browser fallback if Tauri command fails.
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
        toast.success(`Đã lưu file thành công${res.path ? `: ${res.path}` : "."}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xuất file thất bại.");
    } finally {
      setExporting(null);
    }
  }

  async function handleSyncNow() {
    await onRefresh();
    await loadCounts();
    toast.success(
      storageMode === "cloud"
        ? "Đã đồng bộ dữ liệu từ Supabase."
        : "Đã tải lại dữ liệu Offline."
    );
  }

  async function handleCloudSignIn(e: FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured) return;
    setSigningInCloud(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: cloudEmail.trim(),
        password: cloudPassword,
      });
      if (authError) {
        toast.error(authError.message);
        return;
      }
      setCloudPassword("");
      toast.success("Đã đăng nhập Supabase Cloud Sync thành công.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Đăng nhập Cloud thất bại."
      );
    } finally {
      setSigningInCloud(false);
    }
  }

  async function handlePushLocalToCloud() {
    setSyncBusy("push");
    setSyncProgress({ percent: 0, stage: "Đang chuẩn bị đẩy dữ liệu..." });
    try {
      const res = await pushLocalDataToCloud(setSyncProgress);
      if (!res.ok) {
        toast.error(res.errors[0] ?? "Đẩy dữ liệu Offline lên Cloud thất bại.");
        return;
      }
      await onRefresh();
      await loadCounts();
      toast.success(
        `Đã đẩy dữ liệu Offline lên Supabase Cloud (${res.importedCounts.transactions} giao dịch, ${res.importedCounts.accounts} tài khoản).`
      );
    } finally {
      setSyncBusy(null);
      setSyncProgress(null);
    }
  }

  async function handleCacheCloudToLocal() {
    setSyncBusy("cache");
    setSyncProgress({ percent: 0, stage: "Đang tải bản sao Cloud..." });
    try {
      const res = await cacheCloudDataToLocal(setSyncProgress);
      if (!res.ok) {
        toast.error(res.error ?? "Không thể tải bản sao Cloud về Offline.");
        return;
      }
      await loadCounts();
      toast.success(
        `Đã lưu bản sao Cloud (${res.count.toLocaleString("vi-VN")} bản ghi) vào bộ nhớ Offline trên PC.`
      );
    } finally {
      setSyncBusy(null);
      setSyncProgress(null);
    }
  }

  function confirmResetLocalSettings() {
    resetSettings();
    setResetDialogOpen(false);
    toast.success("Đã khôi phục cài đặt cục bộ trên PC về mặc định.");
  }

  function openDeleteModal() {
    setDeleteStep(1);
    setDeleteConfirmText("");
    setDeleteModalOpen(true);
  }

  async function handleConfirmDeleteAll() {
    if (deleteConfirmText.trim() !== "DELETE") return;
    setDeletingAll(true);
    try {
      const res = await softDeleteAllUserData();
      if (!res.ok) {
        toast.error(res.error ?? "Xóa dữ liệu thất bại.");
        return;
      }
      await onRefresh();
      await loadCounts();
      setDeleteModalOpen(false);
      toast.success(
        storageMode === "cloud"
          ? "Đã xóa mềm toàn bộ dữ liệu trên Cloud (đồng bộ qua deleted_at)."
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
    <div className="space-y-6 animate-in fade-in-0 duration-200">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-foreground">
          Cấu hình ứng dụng
        </h2>
        <p className="text-xs text-muted-foreground">
          Cấu hình cá nhân được lưu cục bộ trên PC (<code>localStorage</code>), không làm thay đổi schema Supabase.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Anchor Navigation (Desktop) */}
        <Card className="hidden lg:block sticky top-6">
          <CardContent className="p-3 space-y-1">
            {sections.map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              >
                <Icon className="size-4 text-primary" />
                <span>{label}</span>
              </a>
            ))}
          </CardContent>
        </Card>

        {/* Main Settings Sections */}
        <div className="lg:col-span-3 space-y-6">
          {/* 1. Hồ sơ & Đồng bộ Cloud */}
          <Card id="sec-profile">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
                  <Cloud className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Hồ sơ &amp; Đồng bộ Cloud
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Thông tin hiển thị, tiền tệ mặc định và trạng thái Supabase
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-display-name">Tên hiển thị (PC)</Label>
                  <Input
                    id="settings-display-name"
                    type="text"
                    value={settings.displayName}
                    onChange={(e) =>
                      updateSettings({ displayName: e.target.value })
                    }
                    placeholder="Ví dụ: LongHaiTown"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Tiền tệ mặc định</Label>
                  <Select
                    value={settings.defaultCurrency}
                    onValueChange={(v) => updateSettings({ defaultCurrency: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.code} — {c.label} ({c.symbol})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Storage Status & Cloud Sync */}
              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {storageMode === "cloud" ? (
                        <Badge variant="income">
                          <Cloud className="size-3.5" />
                          Chế độ Supabase Cloud
                        </Badge>
                      ) : (
                        <Badge variant="default">
                          <HardDrive className="size-3.5" />
                          Chế độ Offline (Cục bộ trên PC)
                        </Badge>
                      )}
                      {tableCounts && (
                        <span className="font-mono text-income font-semibold tabular-nums">
                          {totalCloudRows.toLocaleString("vi-VN")} bản ghi active
                        </span>
                      )}
                    </div>

                    {storageMode === "cloud" ? (
                      <>
                        <div className="text-muted-foreground pt-1">
                          Tài khoản:{" "}
                          <span className="font-semibold text-foreground">
                            {userEmail}
                          </span>
                        </div>
                        <div className="text-muted-foreground">
                          Supabase Host:{" "}
                          <code className="text-foreground/85">
                            {getSupabaseHost(SUPABASE_URL)}
                          </code>
                        </div>
                      </>
                    ) : (
                      <div className="text-muted-foreground pt-1">
                        Lưu trữ trong IndexedDB cục bộ — không bắt buộc đăng nhập Supabase.
                      </div>
                    )}

                    <div className="text-muted-foreground">
                      Làm mới gần nhất:{" "}
                      <span className="font-medium text-foreground/85">
                        {lastSyncedAt
                          ? formatDateTimeVi(lastSyncedAt)
                          : "Chưa tải"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={syncing || loadingCounts || syncBusy !== null}
                      onClick={() => void handleSyncNow()}
                    >
                      <RefreshCw
                        className={cn(
                          "size-3.5",
                          (syncing || loadingCounts) && "animate-spin"
                        )}
                      />
                      {storageMode === "cloud" ? "Đồng bộ ngay" : "Tải lại"}
                    </Button>

                    {storageMode === "cloud" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={syncBusy !== null}
                        onClick={onSignOut}
                        className="hover:border-destructive/50 hover:text-destructive"
                      >
                        <LogOut className="size-3.5" />
                        Đăng xuất (về Offline)
                      </Button>
                    )}
                  </div>
                </div>

                {storageMode === "cloud" ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={syncBusy !== null}
                      onClick={() => void handleCacheCloudToLocal()}
                    >
                      {syncBusy === "cache" ? (
                        <Loader2 className="size-3.5 animate-spin text-income" />
                      ) : (
                        <Download className="size-3.5 text-income" />
                      )}
                      Tải bản sao Cloud về Offline
                    </Button>

                    {hasLocalData && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={syncBusy !== null}
                        onClick={() => void handlePushLocalToCloud()}
                        className="border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary"
                      >
                        {syncBusy === "push" ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <UploadCloud className="size-3.5" />
                        )}
                        Đẩy dữ liệu Offline lên Cloud
                      </Button>
                    )}

                    {syncProgress && (
                      <span className="text-xs text-muted-foreground font-mono">
                        {syncProgress.stage} ({syncProgress.percent}%)
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="border-t border-border pt-3 space-y-3">
                    <div className="text-xs font-bold text-foreground flex items-center gap-2">
                      <Cloud className="size-4 text-income" />
                      <span>Cloud Sync (Supabase) — Tùy chọn</span>
                    </div>
                    {!isSupabaseConfigured ? (
                      <p className="text-xs text-muted-foreground">
                        Chưa cấu hình <code>VITE_SUPABASE_URL</code> và{" "}
                        <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> trong{" "}
                        <code>desktop/.env</code>. App hoạt động đầy đủ ở chế độ Offline.
                      </p>
                    ) : (
                      <form
                        onSubmit={handleCloudSignIn}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
                      >
                        <div className="space-y-1">
                          <Label htmlFor="cloud-email" className="text-[11px] text-muted-foreground">
                            Email Supabase
                          </Label>
                          <div className="relative">
                            <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                            <Input
                              id="cloud-email"
                              type="email"
                              required
                              value={cloudEmail}
                              onChange={(e) => setCloudEmail(e.target.value)}
                              placeholder="you@example.com"
                              className="pl-8 text-xs"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="cloud-password" className="text-[11px] text-muted-foreground">
                            Mật khẩu
                          </Label>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                            <Input
                              id="cloud-password"
                              type="password"
                              required
                              value={cloudPassword}
                              onChange={(e) => setCloudPassword(e.target.value)}
                              placeholder="••••••••"
                              className="pl-8 text-xs"
                            />
                          </div>
                        </div>
                        <Button
                          type="submit"
                          variant="income"
                          size="default"
                          disabled={signingInCloud}
                        >
                          {signingInCloud && (
                            <Loader2 className="size-3.5 animate-spin" />
                          )}
                          Đăng nhập Supabase
                        </Button>
                      </form>
                    )}
                  </div>
                )}

                {countsError ? (
                  <p className="text-xs text-destructive">{countsError}</p>
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-muted-foreground">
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
                          className="rounded-lg border border-border bg-card px-2.5 py-2"
                        >
                          <div className="text-[10px] text-muted-foreground truncate">
                            {label}
                          </div>
                          <div className="font-mono text-sm font-bold tabular-nums text-foreground">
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
            </CardContent>
          </Card>

          {/* 2. Sao lưu & Nhập dữ liệu */}
          <Card id="sec-backup">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-income/15 flex items-center justify-center text-income">
                  <Database className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Sao lưu &amp; Nhập dữ liệu
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Xuất dữ liệu ngay và khôi phục tương thích Android Ivy Wallet
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("json")}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 hover:border-primary p-4 text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-sm font-bold text-foreground">
                      Sao lưu Cloud JSON (10 bảng)
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Xuất đầy đủ 10 bảng active ra file <code>.json</code>
                    </p>
                  </div>
                  {exporting === "json" ? (
                    <Loader2 className="size-5 shrink-0 animate-spin text-primary" />
                  ) : (
                    <Download className="size-5 shrink-0 text-primary" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("android-zip")}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 hover:border-income p-4 text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-sm font-bold text-foreground">
                      Sao lưu chuẩn Android (.zip UTF-16)
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Đóng gói <code>IvyWalletCompleteData</code> để khôi phục lên Android
                    </p>
                  </div>
                  {exporting === "android-zip" ? (
                    <Loader2 className="size-5 shrink-0 animate-spin text-income" />
                  ) : (
                    <Download className="size-5 shrink-0 text-income" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("csv-desktop")}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 hover:border-warning p-4 text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-sm font-bold text-foreground">
                      Xuất CSV Excel (11 cột + Tags)
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      UTF-8 BOM mở trực tiếp tiếng Việt trên Excel
                    </p>
                  </div>
                  {exporting === "csv-desktop" ? (
                    <Loader2 className="size-5 shrink-0 animate-spin text-warning" />
                  ) : (
                    <Download className="size-5 shrink-0 text-warning" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("csv-android")}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 hover:border-transfer p-4 text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-sm font-bold text-foreground">
                      Xuất CSV Ivy Android (15 cột)
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Đúng schema <code>IvyCsvRow</code> để nhập vào Ivy Wallet Android
                    </p>
                  </div>
                  {exporting === "csv-android" ? (
                    <Loader2 className="size-5 shrink-0 animate-spin text-transfer" />
                  ) : (
                    <Download className="size-5 shrink-0 text-transfer" />
                  )}
                </button>
              </div>

              <div className="rounded-xl border border-income/35 bg-income/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-income">
                    <UploadCloud className="size-4" />
                    <span>Nhập / Khôi phục dữ liệu từ file</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tự nhận diện Backup Ivy (<code>.zip</code> UTF-16, <code>.json</code> Android &amp; Desktop) và CSV Ivy (15/11 cột); có xem trước Dry-run &amp; tự kiểm tra khóa ngoại (FK).
                  </p>
                </div>
                <Button
                  type="button"
                  variant="income"
                  onClick={() => setImportModalOpen(true)}
                  className="shrink-0"
                >
                  <UploadCloud className="size-4" />
                  Mở trình Nhập dữ liệu
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 3. Hiển thị & Quy tắc tài chính */}
          <Card id="sec-display">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-warning/15 flex items-center justify-center text-warning">
                  <Sliders className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Hiển thị &amp; Quy tắc tài chính
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Đồng bộ các tùy chọn hiển thị &amp; chu kỳ tháng tương tự bản Android
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Giao diện (Theme)</Label>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-[var(--bg-input)] p-1">
                    {themeOptions.map(({ value, label, icon: Icon }) => {
                      const active = settings.theme === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => updateSettings({ theme: value })}
                          className={cn(
                            "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer",
                            active
                              ? "bg-primary text-primary-foreground shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Icon className="size-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Ngày bắt đầu tháng tài chính (1–28)</Label>
                  <Select
                    value={String(settings.startDayOfMonth)}
                    onValueChange={(v) =>
                      updateSettings({ startDayOfMonth: Number(v) })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                        <SelectItem key={day} value={String(day)}>
                          Ngày {day} hàng tháng
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    Kỳ hiện tại:{" "}
                    <strong className="text-foreground/85">
                      {currentPeriodHelper}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <SettingToggleRow
                  checked={settings.hideBalance}
                  onChange={(next) => updateSettings({ hideBalance: next })}
                  label="Ẩn số dư (Hide balance)"
                  description="Che toàn bộ số tiền và số dư bằng •••••• (phím tắt Ctrl + H)"
                />
                <SettingToggleRow
                  checked={settings.hideIncome}
                  onChange={(next) => updateSettings({ hideIncome: next })}
                  label="Ẩn thu nhập (Hide income)"
                  description="Ẩn thẻ Thu nhập, tỷ lệ tiết kiệm và cột Thu nhập trên biểu đồ Tổng quan"
                />
                <SettingToggleRow
                  checked={settings.treatTransfersAsIncomeExpense}
                  onChange={(next) =>
                    updateSettings({ treatTransfersAsIncomeExpense: next })
                  }
                  label="Tính chuyển khoản như Thu / Chi"
                  description="Khi bật, giao dịch TRANSFER được cộng vào cả tổng Chi (tài khoản nguồn) và Thu (tài khoản đích)"
                />
              </div>
            </CardContent>
          </Card>

          {/* 4. Ứng dụng Desktop & Phím tắt */}
          <Card id="sec-desktop">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-transfer/15 flex items-center justify-center text-transfer">
                  <Monitor className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Ứng dụng Desktop &amp; Phím tắt
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Hành vi làm mới nền, khay hệ thống và phím tắt thao tác nhanh trên PC
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-1.5">
                  <Label>Tự động làm mới nền</Label>
                  <Select
                    value={String(settings.autoRefreshMinutes)}
                    onValueChange={(v) =>
                      updateSettings({ autoRefreshMinutes: Number(v) })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Tắt (chỉ làm mới thủ công)</SelectItem>
                      <SelectItem value="5">Mỗi 5 phút</SelectItem>
                      <SelectItem value="15">Mỗi 15 phút</SelectItem>
                      <SelectItem value="30">Mỗi 30 phút</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:pt-5">
                  <SettingToggleRow
                    checked={settings.closeToTray}
                    onChange={(next) => updateSettings({ closeToTray: next })}
                    label="Thu nhỏ xuống System Tray khi đóng"
                    description="Khi bật, bấm nút X cửa sổ app PC sẽ ẩn xuống khay hệ thống thay vì thoát hẳn."
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Keyboard className="size-4 text-primary" />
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
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span className="text-muted-foreground">{item.desc}</span>
                      <kbd className="rounded-md bg-secondary border border-border px-1.5 py-0.5 font-mono text-[10px] font-bold text-foreground shrink-0">
                        {item.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-muted-foreground">
                  Khôi phục cài đặt chỉ đặt lại tùy chọn cục bộ trên PC, không ảnh hưởng dữ liệu tài chính.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setResetDialogOpen(true)}
                  className="hover:border-warning/60 shrink-0"
                >
                  <RotateCcw className="size-3.5 text-warning" />
                  Khôi phục cài đặt mặc định
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 5. Vùng nguy hiểm & Thông tin ứng dụng */}
          <Card id="sec-danger" className="border-destructive/35">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-destructive/15 flex items-center justify-center text-destructive">
                    <ShieldAlert className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-destructive">
                      Vùng nguy hiểm
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {storageMode === "cloud"
                        ? "Xóa mềm toàn bộ 10 bảng dữ liệu trên Supabase Cloud (gắn deleted_at để Android đồng bộ sạch)."
                        : "Xóa mềm toàn bộ 10 bảng dữ liệu Offline cục bộ trên PC."}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={openDeleteModal}
                >
                  <AlertTriangle className="size-3.5" />
                  {storageMode === "cloud"
                    ? "Xóa toàn bộ dữ liệu trên Cloud"
                    : "Xóa toàn bộ dữ liệu cục bộ"}
                </Button>
              </div>

              <div className="border-t border-border pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Info className="size-4 text-primary shrink-0" />
                  <span>
                    <strong className="text-foreground">
                      My Ivy Wallet Desktop
                    </strong>{" "}
                    v{appInfo.version} ({appInfo.os}/{appInfo.arch}) • Tauri v2 + React 19 + Supabase
                  </span>
                </div>
                <span className="font-semibold text-foreground/80">
                  Giấy phép GNU GPL v3.0
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Reset Local Settings AlertDialog */}
      <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Khôi phục cài đặt mặc định?</AlertDialogTitle>
            <AlertDialogDescription>
              Toàn bộ tùy chọn giao diện, ngày bắt đầu tháng và phím tắt cục bộ trên PC sẽ được đặt về mặc định. Dữ liệu tài chính trên Cloud/Offline không bị ảnh hưởng.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmResetLocalSettings}>
              Khôi phục mặc định
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 2-Step Confirmation AlertDialog for Soft-Deleting All Data */}
      <AlertDialog
        open={deleteModalOpen}
        onOpenChange={(next) => {
          if (!next && !deletingAll) setDeleteModalOpen(false);
        }}
      >
        <AlertDialogContent className="border-destructive/40">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" />
              {deleteStep === 1
                ? "Xác nhận xóa toàn bộ dữ liệu?"
                : "Bước 2/2 — Xác nhận lần cuối"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteStep === 1 ? (
                <>
                  Thao tác này sẽ đánh dấu xóa mềm (<code>deleted_at</code>) toàn bộ giao dịch, tài khoản, danh mục, ngân sách, khoản vay và thẻ{" "}
                  {storageMode === "cloud" ? (
                    <>
                      trên tài khoản Cloud <strong>{userEmail}</strong>
                    </>
                  ) : (
                    <strong>cục bộ trên PC</strong>
                  )}
                  . Bạn nên sao lưu JSON trước khi tiếp tục.
                </>
              ) : (
                <>
                  Nhập chính xác chữ{" "}
                  <code className="rounded bg-destructive/15 px-1.5 py-0.5 font-mono font-bold text-destructive">
                    DELETE
                  </code>{" "}
                  vào ô bên dưới để xác nhận xóa toàn bộ dữ liệu{" "}
                  {storageMode === "cloud" ? "trên Cloud" : "cục bộ trên PC"}.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteStep === 1 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting !== null}
              onClick={() => void handleExport("json")}
              className="w-full border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary"
            >
              {exporting === "json" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              Sao lưu Backup JSON ngay
            </Button>
          ) : (
            <Input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Nhập DELETE"
              className="border-destructive/40 focus-visible:border-destructive focus-visible:ring-destructive/25 font-mono"
            />
          )}

          <AlertDialogFooter>
            {deleteStep === 1 ? (
              <>
                <AlertDialogCancel>Hủy</AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeleteStep(2)}
                >
                  Tôi hiểu, tiếp tục
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={deletingAll}
                  onClick={() => setDeleteStep(1)}
                >
                  Quay lại
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={deletingAll || deleteConfirmText.trim() !== "DELETE"}
                  onClick={() => void handleConfirmDeleteAll()}
                >
                  {deletingAll && <Loader2 className="size-3.5 animate-spin" />}
                  {storageMode === "cloud"
                    ? "Xóa vĩnh viễn khỏi Cloud"
                    : "Xóa toàn bộ dữ liệu cục bộ"}
                </Button>
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImportWizardModal
        open={importModalOpen}
        existingAccounts={existingAccounts}
        existingCategories={existingCategories}
        existingTags={existingTags}
        onClose={() => setImportModalOpen(false)}
        onImported={async () => {
          await onRefresh();
          await loadCounts();
          toast.success(
            "Đã nhập dữ liệu và đồng bộ lại toàn bộ số liệu thành công."
          );
        }}
      />
    </div>
  );
}
