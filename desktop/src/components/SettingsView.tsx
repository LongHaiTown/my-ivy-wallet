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
  Languages,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import {
  DARK_THEMES,
  LIGHT_THEMES,
  SUPPORTED_CURRENCIES,
  WIDGET_LAYOUTS,
  useSettings,
  type DarkThemeId,
  type LightThemeId,
  type ThemeMode,
  type WidgetLayoutMode,
} from "@/lib/settings";
import {
  SUPPORTED_LANGUAGES,
  useI18n,
  type TranslationKey,
} from "@/lib/i18n";
import {
  isTauriRuntime,
  saveWidgetPosition,
  type WidgetPosition,
} from "@/lib/windowEvents";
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

const TABLE_LABELS: { key: keyof CloudTableCounts; labelKey: TranslationKey }[] = [
  { key: "transactions", labelKey: "table.transactions" },
  { key: "accounts", labelKey: "table.accounts" },
  { key: "categories", labelKey: "table.categories" },
  { key: "budgets", labelKey: "table.budgets" },
  { key: "tags", labelKey: "table.tags" },
  { key: "tags_association", labelKey: "table.tags_association" },
  { key: "planned_payment_rules", labelKey: "table.planned_payment_rules" },
  { key: "loans", labelKey: "table.loans" },
  { key: "loan_records", labelKey: "table.loan_records" },
  { key: "exchange_rates", labelKey: "table.exchange_rates" },
];

function getSupabaseHost(url: string, fallback: string): string {
  if (!url) return fallback;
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
  const { settings, resolvedDark, updateSettings, resetSettings } = useSettings();
  const { lang, locale, setLanguage, t } = useI18n();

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
    version: "0.2.0",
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
        err instanceof Error ? err.message : t("common.unknownError")
      );
    } finally {
      setLoadingCounts(false);
    }
  }, [storageMode, t]);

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
    return formatFinancialPeriodLabel(key, settings.startDayOfMonth, lang);
  }, [settings.startDayOfMonth, lang]);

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

  async function handleSyncNow() {
    await onRefresh();
    await loadCounts();
    toast.success(
      storageMode === "cloud"
        ? t("settings.syncSuccessCloud")
        : t("settings.syncSuccessLocal")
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
      toast.success(t("settings.cloudSignInSuccess"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings.cloudSignInError")
      );
    } finally {
      setSigningInCloud(false);
    }
  }

  async function handlePushLocalToCloud() {
    setSyncBusy("push");
    setSyncProgress({ percent: 0, stage: t("import.preparing") });
    try {
      const res = await pushLocalDataToCloud(setSyncProgress);
      if (!res.ok) {
        toast.error(res.errors[0] ?? t("settings.pushError"));
        return;
      }
      await onRefresh();
      await loadCounts();
      toast.success(
        t("settings.pushSuccess", {
          tx: res.importedCounts.transactions,
          acc: res.importedCounts.accounts,
        })
      );
    } finally {
      setSyncBusy(null);
      setSyncProgress(null);
    }
  }

  async function handleCacheCloudToLocal() {
    setSyncBusy("cache");
    setSyncProgress({ percent: 0, stage: t("import.preparing") });
    try {
      const res = await cacheCloudDataToLocal(setSyncProgress);
      if (!res.ok) {
        toast.error(res.error ?? t("settings.cacheError"));
        return;
      }
      await loadCounts();
      toast.success(
        t("settings.cacheSuccess", {
          count: res.count.toLocaleString(locale),
        })
      );
    } finally {
      setSyncBusy(null);
      setSyncProgress(null);
    }
  }

  function confirmResetLocalSettings() {
    resetSettings();
    setResetDialogOpen(false);
    toast.success(t("settings.resetSuccess"));
  }

  async function handleResetWidgetPosition() {
    saveWidgetPosition(null);
    if (isTauriRuntime()) {
      try {
        const pos = await invoke<WidgetPosition>("reset_widget_position");
        saveWidgetPosition(pos);
      } catch {
        // Ignore if widget window is unavailable
      }
    }
    toast.success(t("widget.settingsResetPosDone"));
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
        toast.error(res.error ?? t("settings.deleteAllError"));
        return;
      }
      await onRefresh();
      await loadCounts();
      setDeleteModalOpen(false);
      toast.success(
        storageMode === "cloud"
          ? t("settings.deleteAllCloudSuccess")
          : t("settings.deleteAllLocalSuccess")
      );
    } finally {
      setDeletingAll(false);
    }
  }

  const sections = [
    { id: "sec-profile", label: t("settings.navProfile"), icon: User },
    { id: "sec-backup", label: t("settings.navBackup"), icon: Database },
    { id: "sec-display", label: t("settings.navDisplay"), icon: Palette },
    { id: "sec-desktop", label: t("settings.navDesktop"), icon: Monitor },
    { id: "sec-danger", label: t("settings.navDanger"), icon: AlertTriangle },
  ];

  const themeOptions: {
    value: ThemeMode;
    label: string;
    icon: typeof Sun;
  }[] = [
    { value: "light", label: t("settings.themeLight"), icon: Sun },
    { value: "dark", label: t("settings.themeDark"), icon: Moon },
    { value: "auto", label: t("settings.themeAuto"), icon: Monitor },
  ];

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-200">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-foreground">
          {t("settings.header")}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t("settings.subtitle")}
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
          {/* 1. Profile & Cloud Sync */}
          <Card id="sec-profile">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
                  <Cloud className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {t("settings.profileTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.profileDesc")}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-display-name">
                    {t("settings.displayNameLabel")}
                  </Label>
                  <Input
                    id="settings-display-name"
                    type="text"
                    value={settings.displayName}
                    onChange={(e) =>
                      updateSettings({ displayName: e.target.value })
                    }
                    placeholder={t("login.displayNamePlaceholder")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>{t("settings.defaultCurrencyLabel")}</Label>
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
                          {t("settings.modeCloudBadge")}
                        </Badge>
                      ) : (
                        <Badge variant="default">
                          <HardDrive className="size-3.5" />
                          {t("settings.modeOfflineBadge")}
                        </Badge>
                      )}
                      {tableCounts && (
                        <span className="font-mono text-income font-semibold tabular-nums">
                          {t("settings.activeRowsCount", {
                            count: totalCloudRows.toLocaleString(locale),
                          })}
                        </span>
                      )}
                    </div>

                    {storageMode === "cloud" ? (
                      <>
                        <div className="text-muted-foreground pt-1">
                          {t("settings.accountLabel")}{" "}
                          <span className="font-semibold text-foreground">
                            {userEmail}
                          </span>
                        </div>
                        <div className="text-muted-foreground">
                          {t("settings.supabaseHostLabel")}{" "}
                          <code className="text-foreground/85">
                            {getSupabaseHost(
                              SUPABASE_URL,
                              t("settings.notConfigured")
                            )}
                          </code>
                        </div>
                      </>
                    ) : (
                      <div className="text-muted-foreground pt-1">
                        {t("settings.offlineStorageDesc")}
                      </div>
                    )}

                    <div className="text-muted-foreground">
                      {t("settings.lastRefreshed")}{" "}
                      <span className="font-medium text-foreground/85">
                        {lastSyncedAt
                          ? formatDateTimeVi(lastSyncedAt, lang)
                          : t("settings.neverLoaded")}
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
                      {storageMode === "cloud"
                        ? t("settings.syncNow")
                        : t("settings.reload")}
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
                        {t("settings.signOutToOffline")}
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
                      {t("settings.cacheCloudToLocal")}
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
                        {t("settings.pushLocalToCloud")}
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
                      <span>{t("settings.cloudSyncOptional")}</span>
                    </div>
                    {!isSupabaseConfigured ? (
                      <p className="text-xs text-muted-foreground">
                        {t("settings.envMissingDesc")}
                      </p>
                    ) : (
                      <form
                        onSubmit={handleCloudSignIn}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
                      >
                        <div className="space-y-1">
                          <Label
                            htmlFor="cloud-email"
                            className="text-[11px] text-muted-foreground"
                          >
                            {t("settings.supabaseEmail")}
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
                          <Label
                            htmlFor="cloud-password"
                            className="text-[11px] text-muted-foreground"
                          >
                            {t("settings.password")}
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
                          {t("settings.signInSupabase")}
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
                      {t("settings.tableStatsHeader", {
                        mode:
                          storageMode === "cloud"
                            ? t("settings.tableStatsCloud")
                            : t("settings.tableStatsOffline"),
                      })}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {TABLE_LABELS.map(({ key, labelKey }) => (
                        <div
                          key={key}
                          className="rounded-lg border border-border bg-card px-2.5 py-2"
                        >
                          <div className="text-[10px] text-muted-foreground truncate">
                            {t(labelKey)}
                          </div>
                          <div className="font-mono text-sm font-bold tabular-nums text-foreground">
                            {tableCounts
                              ? tableCounts[key].toLocaleString(locale)
                              : t("common.none")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 2. Backup & Data Import */}
          <Card id="sec-backup">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-income/15 flex items-center justify-center text-income">
                  <Database className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {t("settings.backupTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.backupDesc")}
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
                      {t("settings.exportJsonTitle")}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.exportJsonDesc")}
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
                      {t("settings.exportAndroidZipTitle")}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.exportAndroidZipDesc")}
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
                      {t("settings.exportCsvDesktopTitle")}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.exportCsvDesktopDesc")}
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
                      {t("settings.exportCsvAndroidTitle")}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.exportCsvAndroidDesc")}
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
                    <span>{t("settings.importBoxTitle")}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.importBoxDesc")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="income"
                  onClick={() => setImportModalOpen(true)}
                  className="shrink-0"
                >
                  <UploadCloud className="size-4" />
                  {t("settings.openImportWizard")}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 3. Display, Language & Financial Rules */}
          <Card id="sec-display">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-warning/15 flex items-center justify-center text-warning">
                  <Sliders className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {t("settings.displayTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.displayDesc")}
                  </p>
                </div>
              </div>

              {/* Language Switcher */}
              <div className="space-y-1.5">
                <Label className="inline-flex items-center gap-1.5">
                  <Languages className="size-3.5 text-primary" />
                  {t("settings.languageLabel")}
                </Label>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-[var(--bg-input)] p-1 max-w-sm">
                  {SUPPORTED_LANGUAGES.map((item) => {
                    const active = lang === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => setLanguage(item.code)}
                        className={cn(
                          "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer",
                          active
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span className="font-mono text-[10px] opacity-80">
                          {item.code.toUpperCase()}
                        </span>
                        <span>{item.nativeLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>{t("settings.themeLabel")}</Label>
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
                  <Label>{t("settings.startDayLabel")}</Label>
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
                          {t("settings.dayOption", { day })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    {t("settings.currentPeriod")}{" "}
                    <strong className="text-foreground/85">
                      {currentPeriodHelper}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Theme Presets Gallery (Light & Dark) */}
              <div className="space-y-4 pt-1">
                <div className="space-y-2">
                  <Label className="inline-flex items-center gap-1.5">
                    <Sun className="size-3.5 text-warning" />
                    {t("settings.lightThemesLabel")}
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {LIGHT_THEMES.map((id: LightThemeId) => {
                      const selected = settings.lightTheme === id;
                      const isActiveNow = selected && !resolvedDark;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            updateSettings(
                              resolvedDark
                                ? { lightTheme: id, theme: "light" }
                                : { lightTheme: id }
                            )
                          }
                          className={cn(
                            "group flex flex-col gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isActiveNow
                              ? "border-primary bg-primary/5 shadow-xs"
                              : selected
                                ? "border-primary/50 bg-card hover:border-primary"
                                : "border-border bg-card hover:border-foreground/25"
                          )}
                        >
                          <div
                            data-preview-theme={`light:${id}`}
                            className="flex h-16 w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--background)]"
                          >
                            <div className="w-6 shrink-0 border-r border-[var(--border)] bg-[var(--sidebar)] flex flex-col items-center gap-1.5 py-2">
                              <span className="size-2.5 rounded-md bg-[var(--primary)]" />
                              <span className="size-2 rounded-sm bg-[var(--muted-foreground)]/40" />
                              <span className="size-2 rounded-sm bg-[var(--muted-foreground)]/40" />
                            </div>
                            <div className="flex flex-1 flex-col justify-between gap-1.5 p-2">
                              <div
                                className="h-5 w-full rounded-md"
                                style={{
                                  backgroundImage:
                                    "linear-gradient(135deg, var(--hero-from), var(--hero-to))",
                                }}
                              />
                              <div className="grid grid-cols-2 gap-1.5">
                                <div className="h-4 rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 flex items-center">
                                  <span className="h-1.5 w-6 rounded-full bg-[var(--income)]" />
                                </div>
                                <div className="h-4 rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 flex items-center">
                                  <span className="h-1.5 w-5 rounded-full bg-[var(--expense)]" />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-start justify-between gap-2 px-0.5">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-foreground truncate">
                                {t(`settings.lightTheme.${id}` as TranslationKey)}
                              </div>
                              <div className="text-[11px] text-muted-foreground line-clamp-1">
                                {t(`settings.lightThemeDesc.${id}` as TranslationKey)}
                              </div>
                            </div>
                            {selected && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                                <Check className="size-3" />
                                {t("settings.themeActiveBadge")}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="inline-flex items-center gap-1.5">
                    <Moon className="size-3.5 text-primary" />
                    {t("settings.darkThemesLabel")}
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {DARK_THEMES.map((id: DarkThemeId) => {
                      const selected = settings.darkTheme === id;
                      const isActiveNow = selected && resolvedDark;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            updateSettings(
                              !resolvedDark
                                ? { darkTheme: id, theme: "dark" }
                                : { darkTheme: id }
                            )
                          }
                          className={cn(
                            "group flex flex-col gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isActiveNow
                              ? "border-primary bg-primary/5 shadow-xs"
                              : selected
                                ? "border-primary/50 bg-card hover:border-primary"
                                : "border-border bg-card hover:border-foreground/25"
                          )}
                        >
                          <div
                            data-preview-theme={`dark:${id}`}
                            className="flex h-16 w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--background)]"
                          >
                            <div className="w-6 shrink-0 border-r border-[var(--border)] bg-[var(--sidebar)] flex flex-col items-center gap-1.5 py-2">
                              <span className="size-2.5 rounded-md bg-[var(--primary)]" />
                              <span className="size-2 rounded-sm bg-[var(--muted-foreground)]/40" />
                              <span className="size-2 rounded-sm bg-[var(--muted-foreground)]/40" />
                            </div>
                            <div className="flex flex-1 flex-col justify-between gap-1.5 p-2">
                              <div
                                className="h-5 w-full rounded-md"
                                style={{
                                  backgroundImage:
                                    "linear-gradient(135deg, var(--hero-from), var(--hero-to))",
                                }}
                              />
                              <div className="grid grid-cols-2 gap-1.5">
                                <div className="h-4 rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 flex items-center">
                                  <span className="h-1.5 w-6 rounded-full bg-[var(--income)]" />
                                </div>
                                <div className="h-4 rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 flex items-center">
                                  <span className="h-1.5 w-5 rounded-full bg-[var(--expense)]" />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-start justify-between gap-2 px-0.5">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-foreground truncate">
                                {t(`settings.darkTheme.${id}` as TranslationKey)}
                              </div>
                              <div className="text-[11px] text-muted-foreground line-clamp-1">
                                {t(`settings.darkThemeDesc.${id}` as TranslationKey)}
                              </div>
                            </div>
                            {selected && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                                <Check className="size-3" />
                                {t("settings.themeActiveBadge")}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <SettingToggleRow
                  checked={settings.hideBalance}
                  onChange={(next) => updateSettings({ hideBalance: next })}
                  label={t("settings.hideBalanceLabel")}
                  description={t("settings.hideBalanceDesc")}
                />
                <SettingToggleRow
                  checked={settings.hideIncome}
                  onChange={(next) => updateSettings({ hideIncome: next })}
                  label={t("settings.hideIncomeLabel")}
                  description={t("settings.hideIncomeDesc")}
                />
                <SettingToggleRow
                  checked={settings.treatTransfersAsIncomeExpense}
                  onChange={(next) =>
                    updateSettings({ treatTransfersAsIncomeExpense: next })
                  }
                  label={t("settings.treatTransfersLabel")}
                  description={t("settings.treatTransfersDesc")}
                />
              </div>
            </CardContent>
          </Card>

          {/* 4. Desktop App & Shortcuts */}
          <Card id="sec-desktop">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-transfer/15 flex items-center justify-center text-transfer">
                  <Monitor className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {t("settings.desktopTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.desktopDesc")}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-1.5">
                  <Label>{t("settings.autoRefreshLabel")}</Label>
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
                      <SelectItem value="0">
                        {t("settings.autoRefreshOff")}
                      </SelectItem>
                      <SelectItem value="5">
                        {t("settings.autoRefreshMinutes", { min: 5 })}
                      </SelectItem>
                      <SelectItem value="15">
                        {t("settings.autoRefreshMinutes", { min: 15 })}
                      </SelectItem>
                      <SelectItem value="30">
                        {t("settings.autoRefreshMinutes", { min: 30 })}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:pt-5">
                  <SettingToggleRow
                    checked={settings.closeToTray}
                    onChange={(next) => updateSettings({ closeToTray: next })}
                    label={t("settings.closeToTrayLabel")}
                    description={t("settings.closeToTrayDesc")}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-foreground">
                      {t("widget.settingsTitle")}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {t("widget.settingsDesc")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleResetWidgetPosition()}
                    className="h-7 text-xs"
                  >
                    <RotateCcw className="size-3.5" />
                    {t("widget.settingsResetPos")}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SettingToggleRow
                    checked={settings.widgetVisible}
                    onChange={(next) => updateSettings({ widgetVisible: next })}
                    label={t("widget.settingsShowLabel")}
                    description={t("widget.settingsShowDesc")}
                  />
                  <SettingToggleRow
                    checked={settings.widgetAlwaysOnTop}
                    onChange={(next) =>
                      updateSettings({ widgetAlwaysOnTop: next })
                    }
                    label={t("widget.settingsPinLabel")}
                    description={t("widget.settingsPinDesc")}
                  />
                </div>

                {/* Widget Appearance Preset Picker */}
                <div className="space-y-2 pt-1">
                  <Label className="text-xs font-semibold text-foreground">
                    {t("widget.layoutLabel")}
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {WIDGET_LAYOUTS.map((mode: WidgetLayoutMode) => {
                      const selected = settings.widgetLayout === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateSettings({ widgetLayout: mode })}
                          className={cn(
                            "flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            selected
                              ? "border-primary bg-primary/5 shadow-xs"
                              : "border-border bg-card hover:border-foreground/25"
                          )}
                        >
                          {/* Mini Wireframe Preview */}
                          <div className="flex h-16 w-full flex-col justify-center gap-1.5 rounded-lg border border-border bg-background/80 p-2">
                            <div className="flex items-center gap-1">
                              <span className="h-2.5 w-6 rounded-full bg-expense/80" />
                              <span className="h-2.5 w-6 rounded-full bg-income/80" />
                              <span className="size-2.5 rounded-full bg-transfer/80" />
                              <span className="ml-auto size-2 rounded-full bg-muted-foreground/40" />
                            </div>
                            {mode !== "compact" && (
                              <div className="flex items-center justify-between rounded-md border border-border/70 bg-card px-1.5 py-1">
                                <span className="h-1.5 w-8 rounded-full bg-muted-foreground/40" />
                                <span className="h-1.5 w-10 rounded-full bg-foreground/70" />
                              </div>
                            )}
                            {mode === "recent" && (
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                  <span className="h-1 w-12 rounded-full bg-muted-foreground/35" />
                                  <span className="h-1 w-6 rounded-full bg-expense/60" />
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="h-1 w-10 rounded-full bg-muted-foreground/35" />
                                  <span className="h-1 w-6 rounded-full bg-income/60" />
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-foreground">
                                {t(`widget.layout.${mode}` as TranslationKey)}
                              </div>
                              <div className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                                {t(`widget.layoutDesc.${mode}` as TranslationKey)}
                              </div>
                            </div>
                            {selected && (
                              <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                <Check className="size-2.5" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Keyboard className="size-4 text-primary" />
                  <span>{t("settings.shortcutsTitle")}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {[
                    {
                      key: "Ctrl + Shift + I",
                      desc: t("widget.settingsHotkeyLabel"),
                    },
                    { key: "Ctrl + K", desc: t("settings.shortcutCommandPalette") },
                    { key: "N", desc: t("settings.shortcutNewTx") },
                    { key: "Ctrl + H", desc: t("settings.shortcutHideBalance") },
                    { key: "Ctrl + R", desc: t("settings.shortcutSync") },
                    { key: "Ctrl + ,", desc: t("settings.shortcutSettings") },
                    { key: "Esc", desc: t("settings.shortcutEsc") },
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
                  {t("settings.resetDesc")}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setResetDialogOpen(true)}
                  className="hover:border-warning/60 shrink-0"
                >
                  <RotateCcw className="size-3.5 text-warning" />
                  {t("settings.resetButton")}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 5. Danger Zone & App Info */}
          <Card id="sec-danger" className="border-destructive/35">
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-destructive/15 flex items-center justify-center text-destructive">
                    <ShieldAlert className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-destructive">
                      {t("settings.dangerTitle")}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {storageMode === "cloud"
                        ? t("settings.dangerDescCloud")
                        : t("settings.dangerDescLocal")}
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
                    ? t("settings.deleteAllCloudBtn")
                    : t("settings.deleteAllLocalBtn")}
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
                  {t("settings.licenseLabel")}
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
            <AlertDialogTitle>{t("settings.resetDialogTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings.resetDialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmResetLocalSettings}>
              {t("settings.resetConfirm")}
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
                ? t("settings.deleteStep1Title")
                : t("settings.deleteStep2Title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteStep === 1
                ? storageMode === "cloud"
                  ? t("settings.deleteStep1DescCloud", { email: userEmail })
                  : t("settings.deleteStep1DescLocal")
                : t("settings.deleteStep2Desc", {
                    scope:
                      storageMode === "cloud"
                        ? t("settings.deleteScopeCloud")
                        : t("settings.deleteScopeLocal"),
                  })}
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
              {t("settings.backupJsonNow")}
            </Button>
          ) : (
            <Input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={t("settings.deletePlaceholder")}
              className="border-destructive/40 focus-visible:border-destructive focus-visible:ring-destructive/25 font-mono"
            />
          )}

          <AlertDialogFooter>
            {deleteStep === 1 ? (
              <>
                <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeleteStep(2)}
                >
                  {t("settings.continueDelete")}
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
                  {t("common.back")}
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
                    ? t("settings.confirmDeleteCloud")
                    : t("settings.confirmDeleteLocal")}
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
          toast.success(t("settings.importDoneToast"));
        }}
      />
    </div>
  );
}
