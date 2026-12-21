import { useCallback, useEffect, useMemo, useState } from "react";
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
  computeBudgetsProgress,
  computeCategorySpending,
  computeLast6MonthsTrend,
  computeMonthlySummary,
  formatFinancialPeriodLabel,
  getFinancialPeriodKey,
  isValidAndroidTransaction,
  type TransactionRow,
} from "@/lib/finance";
import { argbIntToHex } from "@/lib/format";
import { useSettings, type ThemeMode } from "@/lib/settings";
import { useI18n } from "@/lib/i18n";
import {
  LoginView,
  type OfflineOnboardingOptions,
} from "@/components/LoginView";
import { AppShell, type NavTab } from "@/components/layout/AppShell";
import { DashboardSkeleton } from "@/components/layout/PageSkeleton";
import { EmptyState } from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { OverviewView } from "@/components/OverviewView";
import { TransactionsView } from "@/components/TransactionsView";
import { ManageView } from "@/components/ManageView";
import { SettingsView } from "@/components/SettingsView";
import { TransactionModal } from "@/components/TransactionModal";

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

  // Background auto-refresh interval
  useEffect(() => {
    if (!isReadyToUse || settings.autoRefreshMinutes <= 0) return;
    const intervalMs = settings.autoRefreshMinutes * 60 * 1000;
    const id = window.setInterval(() => {
      void loadData();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isReadyToUse, settings.autoRefreshMinutes, loadData]);

  // Global keyboard shortcuts: N (New TX), Ctrl+H (Hide Balance), Ctrl+R (Sync), Ctrl+, (Settings)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!isReadyToUse) return;
      const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
      const key = e.key.toLowerCase();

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

      if (txModalOpen) return;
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
  }, [isReadyToUse, txModalOpen, settings.hideBalance, updateSettings, loadData]);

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
    const latestDatedTx = validTransactions.find((t) => t.date_time !== null);
    const referenceDate =
      validTransactions.some(
        (t) =>
          t.date_time &&
          getFinancialPeriodKey(new Date(t.date_time), startDay) === currentMonthKey
      ) || !latestDatedTx?.date_time
        ? now
        : new Date(latestDatedTx.date_time);

    const activeMonthKey = getFinancialPeriodKey(referenceDate, startDay);
    const activeMonthLabel = formatFinancialPeriodLabel(
      activeMonthKey,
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
      activeMonthKey,
      periodOptions
    );
    const trend6m = computeLast6MonthsTrend(
      validTransactions,
      referenceDate,
      periodOptions
    );
    const categorySpending = computeCategorySpending(
      validTransactions,
      categories,
      activeMonthKey,
      argbIntToHex,
      startDay
    );
    const budgetsProgress = computeBudgetsProgress(
      budgets,
      validTransactions,
      activeMonthKey,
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
      accountsWithBalance,
      availableBalance,
      savingBalance,
      totalNetWorth,
      activeMonthLabel,
      monthly,
      trend6m,
      categorySpending,
      budgetsProgress,
      categoryUsage,
    };
  }, [bundle, settings.startDayOfMonth, settings.treatTransfersAsIncomeExpense, lang]);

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
            onRefresh={loadData}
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
                transactions={computed.validTransactions}
                availableBalance={computed.availableBalance}
                savingBalance={computed.savingBalance}
                totalNetWorth={computed.totalNetWorth}
                activeMonthLabel={computed.activeMonthLabel}
                monthly={computed.monthly}
                trend6m={computed.trend6m}
                categorySpending={computed.categorySpending}
                budgetsProgress={computed.budgetsProgress}
                onNavigateTransactions={() => setActiveTab("transactions")}
                onEditTransaction={(tx) => {
                  setEditingTx(tx);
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
                onChanged={loadData}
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
          initialTagIds={editingTx ? bundle.txTagsMap[editingTx.id] ?? [] : []}
          accounts={bundle.accounts}
          categories={bundle.categories}
          tags={bundle.tags}
          onClose={() => setTxModalOpen(false)}
          onSaved={loadData}
        />
      )}

      <Toaster />
    </>
  );
}
