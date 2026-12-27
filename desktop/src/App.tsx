import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Session } from "@supabase/supabase-js";
import { Loader2, AlertTriangle, RefreshCw } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  fetchWalletBundle,
  type DataStorageMode,
  type WalletDataBundle,
} from "@/lib/queries";
import {
  isDesktopOnboarded,
  seedStarterLocalData,
  setDesktopOnboarded,
} from "@/lib/localDb";
import {
  computeAccountBalances,
  computeAccountPeriodFlows,
  computeBudgetsProgress,
  computeCategorySpending,
  computeLast6MonthsTrend,
  computeMomDeltaPercent,
  computeMonthlySummary,
  computePeriodPacePercent,
  formatFinancialPeriodLabel,
  getFinancialPeriodKey,
  isValidAndroidTransaction,
  periodKeyToReferenceDate,
  shiftPeriodKey,
  type TransactionRow,
} from "@/lib/finance";
import { argbIntToHex } from "@/lib/format";
import { useSettings, type ThemeMode } from "@/lib/settings";
import { useI18n } from "@/lib/i18n";
import {
  emitCrossWindow,
  isTauriRuntime,
  listenCrossWindow,
  loadWidgetPosition,
  type AuthChangedPayload,
  type DataChangedPayload,
  type QuickTxDraft,
} from "@/lib/windowEvents";
import {
  LoginView,
  type OfflineOnboardingOptions,
} from "@/components/LoginView";
import { AppShell, type NavTab } from "@/components/layout/AppShell";
import { DashboardSkeleton } from "@/components/layout/PageSkeleton";
import { EmptyState } from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { OverviewView, type OverviewTxFilter } from "@/components/OverviewView";
import {
  TransactionsView,
  type TransactionsInitialFilter,
} from "@/components/TransactionsView";
import { ManageView } from "@/components/ManageView";
import { SettingsView } from "@/components/SettingsView";
import { TransactionModal } from "@/components/TransactionModal";
import { CommandPalette } from "@/components/CommandPalette";

export function App() {
  const { settings, updateSettings } = useSettings();
  const { lang, locale, t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [onboarded, setOnboarded] = useState(() => isDesktopOnboarded());
  const [pendingOpenImport, setPendingOpenImport] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [bundle, setBundle] = useState<WalletDataBundle | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRow | null>(null);
  const [txInitialDraft, setTxInitialDraft] = useState<QuickTxDraft | null>(
    null
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string | null>(
    null
  );
  const [txInitialFilter, setTxInitialFilter] =
    useState<TransactionsInitialFilter | null>(null);

  const storageMode: DataStorageMode = session ? "cloud" : "local";
  const isReadyToUse = Boolean(session || onboarded);

  // Listen to Supabase Auth session (optional)
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSession(null);
      setAuthReady(true);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        if (data.session) {
          setDesktopOnboarded(true);
          setOnboarded(true);
        }
        setAuthReady(true);
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        setDesktopOnboarded(true);
        setOnboarded(true);
      }
      void emitCrossWindow<AuthChangedPayload>("ivy:auth-changed", {
        signedIn: Boolean(nextSession),
        onboarded: Boolean(nextSession || isDesktopOnboarded()),
      });
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const loadData = useCallback(async () => {
    if (!isReadyToUse) return;
    const mode: DataStorageMode = session ? "cloud" : "local";
    setLoadingData(true);
    setDataError(null);
    try {
      const next = await fetchWalletBundle(supabase, mode);
      setBundle(next);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : mode === "cloud"
            ? t("shell.loadCloudError")
            : t("shell.loadLocalError")
      );
    } finally {
      setLoadingData(false);
    }
  }, [isReadyToUse, session, t]);

  useEffect(() => {
    if (isReadyToUse) {
      void loadData();
    } else {
      setBundle(null);
      setLastSyncedAt(null);
    }
  }, [isReadyToUse, loadData]);

  // Sync readiness & persisted Mini-Widget visibility to Rust backend
  useEffect(() => {
    if (!isTauriRuntime()) return;
    invoke("set_widget_ready", { ready: isReadyToUse })
      .then(() => {
        if (isReadyToUse && settings.widgetVisible) {
          const savedPos = loadWidgetPosition();
          return invoke("show_widget_window", {
            x: savedPos?.x ?? null,
            y: savedPos?.y ?? null,
            alwaysOnTop: settings.widgetAlwaysOnTop,
            focus: false,
          });
        }
        return invoke("hide_widget_window");
      })
      .catch(() => {});
  }, [isReadyToUse, settings.widgetVisible, settings.widgetAlwaysOnTop]);

  // Cross-window listeners: refresh on widget mutations, open full editor draft, sync visibility
  useEffect(() => {
    const unlistenData = listenCrossWindow<DataChangedPayload>(
      "ivy:data-changed",
      () => {
        void loadData();
      },
      { ignoreSelf: true }
    );

    const openDraft = (raw: string | QuickTxDraft) => {
      try {
        const draft: QuickTxDraft =
          typeof raw === "string" ? (JSON.parse(raw) as QuickTxDraft) : raw;
        setEditingTx(null);
        setTxInitialDraft(draft);
        setTxModalOpen(true);
      } catch {
        // Ignore malformed draft payload
      }
    };

    const unlistenDraftBus = listenCrossWindow<QuickTxDraft>(
      "ivy:open-tx-editor",
      (payload) => openDraft(payload),
      { ignoreSelf: true }
    );

    const tauriCleanups: Array<() => void> = [];
    let active = true;
    if (isTauriRuntime()) {
      listen<boolean>("ivy:widget-visibility", (event) => {
        if (!active) return;
        const visible = Boolean(event.payload);
        if (visible !== settings.widgetVisible) {
          updateSettings({ widgetVisible: visible });
        }
      })
        .then((fn) => {
          if (!active) fn();
          else tauriCleanups.push(fn);
        })
        .catch(() => {});

      listen<string>("ivy:open-tx-editor", (event) => {
        if (!active) return;
        openDraft(event.payload);
      })
        .then((fn) => {
          if (!active) fn();
          else tauriCleanups.push(fn);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      unlistenData();
      unlistenDraftBus();
      tauriCleanups.forEach((fn) => fn());
    };
  }, [loadData, settings.widgetVisible, updateSettings]);

  const handleMutationRefresh = useCallback(async () => {
    await loadData();
    void emitCrossWindow<DataChangedPayload>("ivy:data-changed", {
      reason: "mutation",
    });
  }, [loadData]);

  // Background auto-refresh interval
  useEffect(() => {
    if (!isReadyToUse || settings.autoRefreshMinutes <= 0) return;
    const intervalMs = settings.autoRefreshMinutes * 60 * 1000;
    const id = window.setInterval(() => {
      void loadData();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isReadyToUse, settings.autoRefreshMinutes, loadData]);

    // Global keyboard shortcuts: Ctrl+K (Command Palette), N (New TX), Ctrl+H (Hide Balance), Ctrl+R (Sync), Ctrl+, (Settings)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!isReadyToUse) return;
      const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
      const key = e.key.toLowerCase();

      if (mod && key === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (mod && key === "h") {
        e.preventDefault();
        updateSettings({ hideBalance: !settings.hideBalance });
        return;
      }
      if (mod && key === ",") {
        e.preventDefault();
        setActiveTab("settings");
        return;
      }
      if (mod && key === "r") {
        e.preventDefault();
        void loadData();
        return;
      }

      if (txModalOpen || commandOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (key === "n" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setEditingTx(null);
        setTxModalOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isReadyToUse,
    txModalOpen,
    commandOpen,
    settings.hideBalance,
    updateSettings,
    loadData,
  ]);

  async function handleContinueOffline(options: OfflineOnboardingOptions) {
    updateSettings({
      displayName: options.displayName,
      defaultCurrency: options.defaultCurrency,
    });
    if (options.seedStarterData) {
      await seedStarterLocalData(options.defaultCurrency);
    }
    setDesktopOnboarded(true);
    setOnboarded(true);
    void emitCrossWindow<AuthChangedPayload>("ivy:auth-changed", {
      signedIn: false,
      onboarded: true,
    });
    if (options.openImportImmediately) {
      setActiveTab("settings");
      setPendingOpenImport(true);
    }
  }

  async function handleSignOut() {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setDesktopOnboarded(true);
    setOnboarded(true);
    void emitCrossWindow<AuthChangedPayload>("ivy:auth-changed", {
      signedIn: false,
      onboarded: true,
    });
  }

  const computed = useMemo(() => {
    if (!bundle) return null;
    const { accounts, categories, budgets, transactions } = bundle;
    const activeAccountIds = new Set(accounts.map((a) => a.id));
    const validTransactions = transactions.filter((tx) =>
      isValidAndroidTransaction(tx, activeAccountIds)
    );
    const accountsWithBalance = computeAccountBalances(
      accounts,
      validTransactions
    );
    const availableBalance = accountsWithBalance
      .filter((a) => a.include_in_balance)
      .reduce((sum, a) => sum + a.balance, 0);
    const savingBalance = accountsWithBalance
      .filter((a) => !a.include_in_balance)
      .reduce((sum, a) => sum + a.balance, 0);
    const totalNetWorth = availableBalance + savingBalance;

    const now = new Date();
    const startDay = settings.startDayOfMonth;
    const currentMonthKey = getFinancialPeriodKey(now, startDay);
    const latestDatedTx = validTransactions.find((tx) => tx.date_time !== null);
    const defaultReferenceDate =
      validTransactions.some(
        (tx) =>
          tx.date_time &&
          getFinancialPeriodKey(new Date(tx.date_time), startDay) ===
            currentMonthKey
      ) || !latestDatedTx?.date_time
        ? now
        : new Date(latestDatedTx.date_time);

    const defaultPeriodKey = getFinancialPeriodKey(
      defaultReferenceDate,
      startDay
    );
    const activePeriodKey = selectedPeriodKey ?? defaultPeriodKey;
    const isCurrentPeriod = activePeriodKey === defaultPeriodKey;
    const referenceDate = periodKeyToReferenceDate(activePeriodKey, startDay);
    const previousPeriodKey = shiftPeriodKey(activePeriodKey, -1);

    const activeMonthLabel = formatFinancialPeriodLabel(
      activePeriodKey,
      startDay,
      lang
    );

    const periodOptions = {
      startDayOfMonth: startDay,
      treatTransfersAsIncomeExpense: settings.treatTransfersAsIncomeExpense,
      lang,
    };

    const monthly = computeMonthlySummary(
      validTransactions,
      activePeriodKey,
      periodOptions
    );
    const prevMonthly = computeMonthlySummary(
      validTransactions,
      previousPeriodKey,
      periodOptions
    );
    const incomeDeltaPercent = computeMomDeltaPercent(
      monthly.income,
      prevMonthly.income
    );
    const expenseDeltaPercent = computeMomDeltaPercent(
      monthly.expense,
      prevMonthly.expense
    );
    const periodPacePercent = computePeriodPacePercent(
      activePeriodKey,
      startDay,
      now
    );
    const accountPeriodFlows = computeAccountPeriodFlows(
      validTransactions,
      activePeriodKey,
      periodOptions
    );
    const periodTransactions = validTransactions.filter(
      (tx) =>
        tx.date_time !== null &&
        getFinancialPeriodKey(new Date(tx.date_time), startDay) ===
          activePeriodKey
    );

    const trend6m = computeLast6MonthsTrend(
      validTransactions,
      referenceDate,
      periodOptions
    );
    const categorySpending = computeCategorySpending(
      validTransactions,
      categories,
      activePeriodKey,
      argbIntToHex,
      startDay,
      t("common.uncategorized")
    );
    const budgetsProgress = computeBudgetsProgress(
      budgets,
      validTransactions,
      activePeriodKey,
      startDay
    );

    const categoryUsage: Record<string, number> = {};
    for (const tx of validTransactions) {
      if (tx.category_id) {
        categoryUsage[tx.category_id] = (categoryUsage[tx.category_id] ?? 0) + 1;
      }
    }

    return {
      validTransactions,
      periodTransactions,
      accountsWithBalance,
      availableBalance,
      savingBalance,
      totalNetWorth,
      activePeriodKey,
      isCurrentPeriod,
      activeMonthLabel,
      monthly,
      incomeDeltaPercent,
      expenseDeltaPercent,
      periodPacePercent,
      accountPeriodFlows,
      trend6m,
      categorySpending,
      budgetsProgress,
      categoryUsage,
    };
  }, [
    bundle,
    selectedPeriodKey,
    settings.startDayOfMonth,
    settings.treatTransfersAsIncomeExpense,
    lang,
    t,
  ]);

  const navigateToTransactions = useCallback((filter?: OverviewTxFilter) => {
    if (filter && (filter.accountId || filter.categoryId || filter.monthKey)) {
      setTxInitialFilter({ ...filter, nonce: Date.now() });
    }
    setActiveTab("transactions");
  }, []);

  function cycleTheme() {
    const nextMap: Record<ThemeMode, ThemeMode> = {
      light: "dark",
      dark: "auto",
      auto: "light",
    };
    updateSettings({ theme: nextMap[settings.theme] });
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isReadyToUse) {
    return (
      <>
        <LoginView onContinueOffline={handleContinueOffline} />
        <Toaster />
      </>
    );
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onTabChange={setActiveTab}
        storageMode={storageMode}
        userEmail={session?.user.email ?? ""}
        displayName={settings.displayName}
        subtitle={
          computed && bundle
            ? t("shell.subtitle", {
                period: computed.activeMonthLabel,
                count: computed.validTransactions.length.toLocaleString(locale),
                mode:
                  storageMode === "cloud"
                    ? t("shell.modeCloud")
                    : t("shell.modeOffline"),
              })
            : t("common.loadingData")
        }
        theme={settings.theme}
        onCycleTheme={cycleTheme}
        hideBalance={settings.hideBalance}
        onToggleHideBalance={() =>
          updateSettings({ hideBalance: !settings.hideBalance })
        }
        refreshing={loadingData}
        onRefresh={() => void loadData()}
        onQuickAdd={() => {
          setEditingTx(null);
          setTxModalOpen(true);
        }}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onSignOut={() => void handleSignOut()}
      >
        {dataError && (
          <div className="mb-4 rounded-2xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-xs text-destructive">
            {dataError}
          </div>
        )}

        {activeTab === "settings" ? (
          <SettingsView
            storageMode={storageMode}
            userEmail={session?.user.email ?? ""}
            lastSyncedAt={lastSyncedAt}
            syncing={loadingData}
            existingAccounts={bundle?.accounts ?? []}
            existingCategories={bundle?.categories ?? []}
            existingTags={bundle?.tags ?? []}
            initialOpenImport={pendingOpenImport}
            onClearInitialOpenImport={() => setPendingOpenImport(false)}
            onRefresh={handleMutationRefresh}
            onSignOut={() => void handleSignOut()}
          />
        ) : !bundle || !computed ? (
          dataError ? (
            <EmptyState
              icon={AlertTriangle}
              variant="error"
              title={t("shell.loadErrorTitle")}
              description={dataError}
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadData()}
                >
                  <RefreshCw className="size-3.5" />
                  {t("common.retry")}
                </Button>
              }
            />
          ) : (
            <DashboardSkeleton />
          )
        ) : (
          <>
            {activeTab === "overview" && (
              <OverviewView
                accounts={bundle.accounts}
                accountsWithBalance={computed.accountsWithBalance}
                categories={bundle.categories}
                periodTransactions={computed.periodTransactions}
                availableBalance={computed.availableBalance}
                savingBalance={computed.savingBalance}
                totalNetWorth={computed.totalNetWorth}
                activePeriodKey={computed.activePeriodKey}
                activeMonthLabel={computed.activeMonthLabel}
                isCurrentPeriod={computed.isCurrentPeriod}
                monthly={computed.monthly}
                incomeDeltaPercent={computed.incomeDeltaPercent}
                expenseDeltaPercent={computed.expenseDeltaPercent}
                periodPacePercent={computed.periodPacePercent}
                accountPeriodFlows={computed.accountPeriodFlows}
                trend6m={computed.trend6m}
                categorySpending={computed.categorySpending}
                budgetsProgress={computed.budgetsProgress}
                onShiftPeriod={(delta) =>
                  setSelectedPeriodKey(
                    shiftPeriodKey(computed.activePeriodKey, delta)
                  )
                }
                onSelectPeriodKey={(key) => setSelectedPeriodKey(key)}
                onResetToCurrentPeriod={() => setSelectedPeriodKey(null)}
                onNavigateTransactions={navigateToTransactions}
                onEditTransaction={(tx) => {
                  setEditingTx(tx);
                  setTxModalOpen(true);
                }}
                onQuickAdd={() => {
                  setEditingTx(null);
                  setTxModalOpen(true);
                }}
              />
            )}

            {activeTab === "transactions" && (
              <TransactionsView
                transactions={computed.validTransactions}
                accounts={bundle.accounts}
                categories={bundle.categories}
                tags={bundle.tags}
                txTagsMap={bundle.txTagsMap}
                initialFilter={txInitialFilter}
                onAddTransaction={() => {
                  setEditingTx(null);
                  setTxModalOpen(true);
                }}
                onEditTransaction={(tx) => {
                  setEditingTx(tx);
                  setTxModalOpen(true);
                }}
              />
            )}

            {activeTab === "manage" && (
              <ManageView
                accounts={computed.accountsWithBalance}
                categories={bundle.categories}
                categoryUsage={computed.categoryUsage}
                budgetsProgress={computed.budgetsProgress}
                activeMonthLabel={computed.activeMonthLabel}
                onChanged={handleMutationRefresh}
                onOpenSettings={() => setActiveTab("settings")}
              />
            )}
          </>
        )}
      </AppShell>

      {bundle && (
        <TransactionModal
          open={txModalOpen}
          editingTx={editingTx}
          initialDraft={txInitialDraft}
          initialTagIds={editingTx ? bundle.txTagsMap[editingTx.id] ?? [] : []}
          accounts={bundle.accounts}
          categories={bundle.categories}
          tags={bundle.tags}
          onClose={() => {
            setTxModalOpen(false);
            setTxInitialDraft(null);
          }}
          onSaved={handleMutationRefresh}
        />
      )}

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        accounts={bundle?.accounts ?? []}
        categories={bundle?.categories ?? []}
        transactions={computed?.validTransactions ?? []}
        onNavigate={setActiveTab}
        onFilterTransactions={navigateToTransactions}
        onEditTransaction={(tx) => {
          setEditingTx(tx);
          setTxModalOpen(true);
        }}
        onQuickAdd={() => {
          setEditingTx(null);
          setTxModalOpen(true);
        }}
        onRefresh={() => void loadData()}
        onToggleHideBalance={() =>
          updateSettings({ hideBalance: !settings.hideBalance })
        }
        onCycleTheme={cycleTheme}
        onToggleLanguage={() =>
          updateSettings({ language: settings.language === "vi" ? "en" : "vi" })
        }
      />

      <Toaster />
    </>
  );
}
