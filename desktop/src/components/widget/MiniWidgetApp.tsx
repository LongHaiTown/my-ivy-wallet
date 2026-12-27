import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CloudOff,
  GripVertical,
  Loader2,
  Minus,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  fetchWidgetMeta,
  fetchWidgetSummary,
  type DataStorageMode,
  type WidgetMetaBundle,
} from "@/lib/queries";
import type { TransactionRow } from "@/lib/finance";
import type { TxType } from "@/lib/actions";
import { useSettings } from "@/lib/settings";
import { useI18n } from "@/lib/i18n";
import {
  emitCrossWindow,
  isTauriRuntime,
  listenCrossWindow,
  saveWidgetPosition,
  type AuthChangedPayload,
  type DataChangedPayload,
  type QuickTxDraft,
  type WidgetPosition,
} from "@/lib/windowEvents";
import { WidgetQuickForm } from "@/components/widget/WidgetQuickForm";
import { WidgetInfoPanel } from "@/components/widget/WidgetInfoPanel";
import { cn } from "@/lib/utils";

const COMPACT_WIDTH = 352;
const COMPACT_HEIGHT = 68;
const OUTER_GUTTER_Y = 24; // p-3 top + bottom transparent shadow gutter

type SyncVisualState =
  | "idle"
  | "syncing"
  | "synced"
  | "offline"
  | "error"
  | "expired";

export function MiniWidgetApp() {
  const { settings, updateSettings } = useSettings();
  const { locale, t } = useI18n();

  const cardRef = useRef<HTMLDivElement | null>(null);
  const lastRequestedHeightRef = useRef<number>(COMPACT_HEIGHT);

  const [signedIn, setSignedIn] = useState(false);
  const [meta, setMeta] = useState<WidgetMetaBundle>({
    accounts: [],
    categories: [],
  });
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [expandedType, setExpandedType] = useState<TxType | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);

  const [syncState, setSyncState] = useState<SyncVisualState>("offline");
  const [lastSyncedLabel, setLastSyncedLabel] = useState<string>("");
  const [savedBanner, setSavedBanner] = useState(false);

  const posDebounceRef = useRef<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  const storageMode: DataStorageMode = signedIn ? "cloud" : "local";
  const needsTransactions = settings.widgetLayout !== "compact";

  const refreshAuthAndMeta = useCallback(async () => {
    let isCloud = false;
    if (isSupabaseConfigured) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        isCloud = Boolean(session);
      } catch {
        isCloud = false;
      }
    }
    setSignedIn(isCloud);
    setSyncState((prev) => {
      if (!isCloud) return "offline";
      return prev === "offline" ? "idle" : prev;
    });

    const mode: DataStorageMode = isCloud ? "cloud" : "local";
    try {
      if (needsTransactions) {
        const nextSummary = await fetchWidgetSummary(supabase, mode);
        setMeta({
          accounts: nextSummary.accounts,
          categories: nextSummary.categories,
        });
        setTransactions(nextSummary.transactions);
      } else {
        const nextMeta = await fetchWidgetMeta(supabase, mode);
        setMeta(nextMeta);
      }
    } catch {
      // Keep previous cached metadata if offline temporarily
    }
  }, [needsTransactions]);

  useEffect(() => {
    void refreshAuthAndMeta();
  }, [refreshAuthAndMeta]);

  // Listen to cross-window data & auth updates from Main Window
  useEffect(() => {
    const unlistenData = listenCrossWindow<DataChangedPayload>(
      "ivy:data-changed",
      () => {
        void refreshAuthAndMeta();
      },
      { ignoreSelf: true }
    );

    const unlistenAuth = listenCrossWindow<AuthChangedPayload>(
      "ivy:auth-changed",
      () => {
        void refreshAuthAndMeta();
      },
      { ignoreSelf: true }
    );

    return () => {
      unlistenData();
      unlistenAuth();
    };
  }, [refreshAuthAndMeta]);

  // Listen to Rust native events: Ctrl+Shift+I summon & drag move persistence
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    const cleanups: Array<() => void> = [];

    listen("ivy:widget-summon", () => {
      if (!active) return;
      setExpandedType((prev) => prev ?? "EXPENSE");
      setFocusNonce((n) => n + 1);
    })
      .then((unlisten) => {
        if (!active) unlisten();
        else cleanups.push(unlisten);
      })
      .catch(() => {});

    listen<WidgetPosition>("ivy:widget-moved", (event) => {
      if (!active) return;
      if (posDebounceRef.current) {
        window.clearTimeout(posDebounceRef.current);
      }
      posDebounceRef.current = window.setTimeout(() => {
        saveWidgetPosition(event.payload);
      }, 250);
    })
      .then((unlisten) => {
        if (!active) unlisten();
        else cleanups.push(unlisten);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (posDebounceRef.current) window.clearTimeout(posDebounceRef.current);
      cleanups.forEach((fn) => fn());
    };
  }, []);

  // Auto-fit native Tauri window height to rendered card across all layouts & form states
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const isFormExpanded = expandedType !== null;
    const isTallIdle = settings.widgetLayout !== "compact";

    if (!isFormExpanded && !isTallIdle) {
      if (lastRequestedHeightRef.current !== COMPACT_HEIGHT) {
        lastRequestedHeightRef.current = COMPACT_HEIGHT;
        invoke("resize_widget_window", {
          width: COMPACT_WIDTH,
          height: COMPACT_HEIGHT,
          expanded: false,
        }).catch(() => {});
      }
      return;
    }

    const syncHeight = () => {
      const el = cardRef.current;
      if (!el) return;
      const targetHeight = Math.min(
        520,
        Math.max(COMPACT_HEIGHT, Math.ceil(el.offsetHeight) + OUTER_GUTTER_Y)
      );
      if (Math.abs(targetHeight - lastRequestedHeightRef.current) >= 2) {
        lastRequestedHeightRef.current = targetHeight;
        invoke("resize_widget_window", {
          width: COMPACT_WIDTH,
          height: targetHeight,
          expanded: isFormExpanded,
        }).catch(() => {});
      }
    };

    syncHeight();
    const el = cardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      syncHeight();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [expandedType, settings.widgetLayout]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  function handleOpenForm(type: TxType) {
    if (expandedType === type) {
      setExpandedType(null);
      return;
    }
    setExpandedType(type);
    setFocusNonce((n) => n + 1);
  }

  function handleCollapse() {
    setExpandedType(null);
  }

  function handleHideWidget() {
    setExpandedType(null);
    updateSettings({ widgetVisible: false });
    if (isTauriRuntime()) {
      invoke("hide_widget_window").catch(() => {});
    }
  }

  function handleTogglePin() {
    updateSettings({ widgetAlwaysOnTop: !settings.widgetAlwaysOnTop });
  }

  function handleTxSaved() {
    setExpandedType(null);
    setSavedBanner(true);
    if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => {
      setSavedBanner(false);
    }, 1800);

    void emitCrossWindow<DataChangedPayload>("ivy:data-changed", {
      reason: "tx-created",
    });
    if (needsTransactions) {
      void refreshAuthAndMeta();
    }
  }

  function handleOpenFullEditor(draft: QuickTxDraft) {
    setExpandedType(null);
    if (isTauriRuntime()) {
      invoke("open_main_with_draft", {
        draftJson: JSON.stringify(draft),
      }).catch(() => {});
    } else {
      void emitCrossWindow("ivy:open-tx-editor", draft);
    }
  }

  // Strictly PULL-ONLY 1-click Cloud Sync (never auto-pushes localDb)
  async function handleOneClickSync() {
    if (syncState === "syncing") return;
    if (!isSupabaseConfigured || !signedIn) {
      setSyncState("offline");
      return;
    }

    setSyncState("syncing");
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session) {
        setSignedIn(false);
        setSyncState("expired");
        return;
      }

      if (needsTransactions) {
        const nextSummary = await fetchWidgetSummary(supabase, "cloud");
        setMeta({
          accounts: nextSummary.accounts,
          categories: nextSummary.categories,
        });
        setTransactions(nextSummary.transactions);
      } else {
        const nextMeta = await fetchWidgetMeta(supabase, "cloud");
        setMeta(nextMeta);
      }

      const nowIso = new Date().toISOString();
      const timeText = new Date(nowIso).toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
      });
      setLastSyncedLabel(timeText);
      setSyncState("synced");

      await emitCrossWindow<DataChangedPayload>("ivy:data-changed", {
        reason: "sync",
        lastSyncedAt: nowIso,
      });

      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        setSyncState((curr) => (curr === "synced" ? "idle" : curr));
      }, 3000);
    } catch {
      setSyncState("error");
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        setSyncState((curr) => (curr === "error" ? "idle" : curr));
      }, 3000);
    }
  }

  const syncTitle = savedBanner
    ? t("widget.savedToast")
    : syncState === "offline"
      ? t("widget.offlineHint")
      : syncState === "synced" && lastSyncedLabel
        ? t("widget.syncedAt", { time: lastSyncedLabel })
        : syncState === "expired"
          ? t("widget.sessionExpired")
          : syncState === "error"
            ? t("widget.syncError")
            : t("widget.sync");

  return (
    // 12px transparent outer gutter so CSS shadow never clips against HWND border
    <div className="flex h-full w-full items-start justify-center p-3 select-none">
      <div
        ref={cardRef}
        className="flex w-full flex-col overflow-hidden rounded-2xl border border-border bg-card/98 text-card-foreground shadow-lg"
      >
        {/* Unified Sleek Floating Dock Row (h-11 = 44px) */}
        <div className="flex h-11 items-center gap-1 px-1.5">
          {/* Native Drag Handle ONLY on grip so buttons never lose clicks */}
          <div
            data-tauri-drag-region
            title={t("widget.dragHint")}
            className="flex h-7 w-5 shrink-0 cursor-grab items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-muted/70 hover:text-foreground active:cursor-grabbing"
          >
            <GripVertical className="pointer-events-none size-3.5" />
          </div>

          {/* Unified Type Switcher Pills: Expense / Income / Transfer */}
          <button
            type="button"
            onClick={() => handleOpenForm("EXPENSE")}
            title={`+ ${t("widget.expenseShort")}`}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors cursor-pointer",
              expandedType === "EXPENSE"
                ? "bg-expense text-expense-foreground shadow-xs"
                : "bg-expense/12 text-expense hover:bg-expense/20"
            )}
          >
            <Minus className="size-3" />
            <span>{t("widget.expenseShort")}</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenForm("INCOME")}
            title={`+ ${t("widget.incomeShort")}`}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors cursor-pointer",
              expandedType === "INCOME"
                ? "bg-income text-income-foreground shadow-xs"
                : "bg-income/12 text-income hover:bg-income/20"
            )}
          >
            <Plus className="size-3" />
            <span>{t("widget.incomeShort")}</span>
          </button>

          <button
            type="button"
            disabled={meta.accounts.length < 2 && expandedType === null}
            onClick={() => handleOpenForm("TRANSFER")}
            title={
              meta.accounts.length < 2
                ? t("widget.needTwoAccounts")
                : t("widget.transferShort")
            }
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
              expandedType === "TRANSFER"
                ? "bg-transfer text-transfer-foreground shadow-xs"
                : "bg-transfer/12 text-transfer hover:bg-transfer/20"
            )}
          >
            <ArrowLeftRight className="size-3.5" />
          </button>

          <div className="flex-1" />

          {/* Quiet Right Utility Group: Compact Sync Icon + Pin + Hide */}
          <button
            type="button"
            onClick={() => void handleOneClickSync()}
            title={syncTitle}
            className={cn(
              "inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer",
              savedBanner || syncState === "synced"
                ? "bg-income/15 text-income"
                : syncState === "offline"
                  ? "text-muted-foreground/75 hover:bg-muted/80 hover:text-foreground"
                  : syncState === "error" || syncState === "expired"
                    ? "bg-destructive/12 text-destructive hover:bg-destructive/20"
                    : "bg-primary/12 text-primary hover:bg-primary/20"
            )}
          >
            {savedBanner || syncState === "synced" ? (
              <Check className="size-3.5" />
            ) : syncState === "syncing" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : syncState === "offline" ? (
              <CloudOff className="size-3.5" />
            ) : syncState === "error" || syncState === "expired" ? (
              <AlertTriangle className="size-3.5" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleTogglePin}
            title={
              settings.widgetAlwaysOnTop
                ? t("widget.pinOn")
                : t("widget.pinOff")
            }
            className={cn(
              "inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer",
              settings.widgetAlwaysOnTop
                ? "bg-primary/12 text-primary hover:bg-primary/20"
                : "text-muted-foreground/75 hover:bg-muted/80 hover:text-foreground"
            )}
          >
            {settings.widgetAlwaysOnTop ? (
              <Pin className="size-3.5" />
            ) : (
              <PinOff className="size-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleHideWidget}
            title={t("widget.hide")}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-muted/80 hover:text-foreground cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>

        {/* Rich Info Panel (Balance / Balance & Recent) when Quick Form is closed */}
        {!expandedType && settings.widgetLayout !== "compact" && (
          <WidgetInfoPanel
            layout={settings.widgetLayout}
            accounts={meta.accounts}
            categories={meta.categories}
            transactions={transactions}
          />
        )}

        {/* Streamlined Expanded Quick Form (No duplicate type bar) */}
        {expandedType && (
          <div className="border-t border-border/70">
            <WidgetQuickForm
              type={expandedType}
              accounts={meta.accounts}
              categories={meta.categories}
              storageMode={storageMode}
              focusNonce={focusNonce}
              onCancel={handleCollapse}
              onSaved={handleTxSaved}
              onOpenFullEditor={handleOpenFullEditor}
              onSessionExpired={() => {
                setSignedIn(false);
                setSyncState("expired");
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
