import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { normalizeLanguage, type AppLanguage } from "@/lib/i18n/types";
import {
  emitCrossWindow,
  isTauriRuntime,
  listenCrossWindow,
  type SettingsChangedPayload,
} from "@/lib/windowEvents";

export type ThemeMode = "light" | "dark" | "auto";
export type WidgetLayoutMode = "compact" | "balance" | "recent";
export type LightThemeId =
  | "ivy-classic"
  | "warm-paper"
  | "mint-finance"
  | "ocean-crisp";
export type DarkThemeId =
  | "slate-indigo"
  | "soft-graphite"
  | "midnight-ocean"
  | "ivy-obsidian";

export const LIGHT_THEMES: LightThemeId[] = [
  "ivy-classic",
  "warm-paper",
  "mint-finance",
  "ocean-crisp",
];

export const DARK_THEMES: DarkThemeId[] = [
  "slate-indigo",
  "soft-graphite",
  "midnight-ocean",
  "ivy-obsidian",
];

export const WIDGET_LAYOUTS: WidgetLayoutMode[] = [
  "compact",
  "balance",
  "recent",
];

export interface DesktopSettings {
  displayName: string;
  defaultCurrency: string;
  language: AppLanguage;
  theme: ThemeMode;
  lightTheme: LightThemeId;
  darkTheme: DarkThemeId;
  startDayOfMonth: number;
  hideBalance: boolean;
  hideIncome: boolean;
  treatTransfersAsIncomeExpense: boolean;
  autoRefreshMinutes: number;
  closeToTray: boolean;
  widgetVisible: boolean;
  widgetAlwaysOnTop: boolean;
  widgetLayout: WidgetLayoutMode;
}

export interface CurrencyOption {
  code: string;
  label: string;
  symbol: string;
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  { code: "VND", label: "Việt Nam Đồng", symbol: "₫" },
  { code: "USD", label: "US Dollar", symbol: "$" },
  { code: "EUR", label: "Euro", symbol: "€" },
  { code: "JPY", label: "Japanese Yen", symbol: "¥" },
  { code: "GBP", label: "British Pound", symbol: "£" },
  { code: "AUD", label: "Australian Dollar", symbol: "A$" },
  { code: "CAD", label: "Canadian Dollar", symbol: "C$" },
  { code: "SGD", label: "Singapore Dollar", symbol: "S$" },
  { code: "KRW", label: "South Korean Won", symbol: "₩" },
  { code: "THB", label: "Thai Baht", symbol: "฿" },
  { code: "CNY", label: "Chinese Yuan", symbol: "¥" },
];

export const DEFAULT_SETTINGS: DesktopSettings = {
  displayName: "",
  defaultCurrency: "VND",
  language: "vi",
  theme: "dark",
  lightTheme: "ivy-classic",
  darkTheme: "slate-indigo",
  startDayOfMonth: 1,
  hideBalance: false,
  hideIncome: false,
  treatTransfersAsIncomeExpense: false,
  autoRefreshMinutes: 0,
  closeToTray: true,
  widgetVisible: false,
  widgetAlwaysOnTop: true,
  widgetLayout: "compact",
};

const SETTINGS_STORAGE_KEY = "ivy-desktop-settings";
const LEGACY_THEME_KEY = "ivy-desktop-theme";
const ALLOWED_REFRESH_MINUTES = new Set([0, 5, 15, 30]);

function clampStartDay(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1;
  return Math.min(28, Math.max(1, Math.trunc(num)));
}

function normalizeTheme(value: unknown): ThemeMode {
  if (value === "light" || value === "dark" || value === "auto") {
    return value;
  }
  return DEFAULT_SETTINGS.theme;
}

function normalizeLightTheme(value: unknown): LightThemeId {
  if (typeof value === "string" && LIGHT_THEMES.includes(value as LightThemeId)) {
    return value as LightThemeId;
  }
  return DEFAULT_SETTINGS.lightTheme;
}

function normalizeDarkTheme(value: unknown): DarkThemeId {
  if (typeof value === "string" && DARK_THEMES.includes(value as DarkThemeId)) {
    return value as DarkThemeId;
  }
  return DEFAULT_SETTINGS.darkTheme;
}

function normalizeCurrency(value: unknown): string {
  if (typeof value === "string" && value.trim()) {
    return value.trim().toUpperCase();
  }
  return DEFAULT_SETTINGS.defaultCurrency;
}

function normalizeAutoRefresh(value: unknown): number {
  const num = Number(value);
  return ALLOWED_REFRESH_MINUTES.has(num) ? num : 0;
}

function normalizeWidgetLayout(value: unknown): WidgetLayoutMode {
  if (
    typeof value === "string" &&
    WIDGET_LAYOUTS.includes(value as WidgetLayoutMode)
  ) {
    return value as WidgetLayoutMode;
  }
  return DEFAULT_SETTINGS.widgetLayout;
}

export function loadSettings(): DesktopSettings {
  if (typeof window === "undefined") {
    return { ...DEFAULT_SETTINGS };
  }

  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      const legacyTheme = window.localStorage.getItem(LEGACY_THEME_KEY);
      return {
        ...DEFAULT_SETTINGS,
        theme:
          legacyTheme === "light" || legacyTheme === "dark"
            ? legacyTheme
            : DEFAULT_SETTINGS.theme,
      };
    }

    const parsed = JSON.parse(raw) as Partial<DesktopSettings>;
    return {
      displayName:
        typeof parsed.displayName === "string"
          ? parsed.displayName
          : DEFAULT_SETTINGS.displayName,
      defaultCurrency: normalizeCurrency(parsed.defaultCurrency),
      language: normalizeLanguage(parsed.language),
      theme: normalizeTheme(parsed.theme),
      lightTheme: normalizeLightTheme(parsed.lightTheme),
      darkTheme: normalizeDarkTheme(parsed.darkTheme),
      startDayOfMonth: clampStartDay(parsed.startDayOfMonth),
      hideBalance:
        typeof parsed.hideBalance === "boolean"
          ? parsed.hideBalance
          : DEFAULT_SETTINGS.hideBalance,
      hideIncome:
        typeof parsed.hideIncome === "boolean"
          ? parsed.hideIncome
          : DEFAULT_SETTINGS.hideIncome,
      treatTransfersAsIncomeExpense:
        typeof parsed.treatTransfersAsIncomeExpense === "boolean"
          ? parsed.treatTransfersAsIncomeExpense
          : DEFAULT_SETTINGS.treatTransfersAsIncomeExpense,
      autoRefreshMinutes: normalizeAutoRefresh(parsed.autoRefreshMinutes),
      closeToTray:
        typeof parsed.closeToTray === "boolean"
          ? parsed.closeToTray
          : DEFAULT_SETTINGS.closeToTray,
      widgetVisible:
        typeof parsed.widgetVisible === "boolean"
          ? parsed.widgetVisible
          : DEFAULT_SETTINGS.widgetVisible,
      widgetAlwaysOnTop:
        typeof parsed.widgetAlwaysOnTop === "boolean"
          ? parsed.widgetAlwaysOnTop
          : DEFAULT_SETTINGS.widgetAlwaysOnTop,
      widgetLayout: normalizeWidgetLayout(parsed.widgetLayout),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: DesktopSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    if (settings.theme === "light" || settings.theme === "dark") {
      window.localStorage.setItem(LEGACY_THEME_KEY, settings.theme);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveIsDark(theme: ThemeMode): boolean {
  if (theme === "auto") return getSystemPrefersDark();
  return theme === "dark";
}

interface SettingsContextValue {
  settings: DesktopSettings;
  resolvedDark: boolean;
  updateSettings: (patch: Partial<DesktopSettings>) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<DesktopSettings>(() => loadSettings());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    setSystemDark(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const resolvedDark =
    settings.theme === "auto" ? systemDark : settings.theme === "dark";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedDark);
    document.documentElement.dataset.lightTheme = settings.lightTheme;
    document.documentElement.dataset.darkTheme = settings.darkTheme;
    document.documentElement.lang = settings.language;
  }, [settings.lightTheme, settings.darkTheme, settings.language, resolvedDark]);

  // Listen to settings changes from the other window (loop-free via senderWindow filter)
  useEffect(() => {
    return listenCrossWindow<SettingsChangedPayload>(
      "ivy:settings-changed",
      () => {
        setSettings(loadSettings());
      },
      { ignoreSelf: true }
    );
  }, []);

  useEffect(() => {
    if (isTauriRuntime()) {
      invoke("set_close_to_tray", { enabled: settings.closeToTray }).catch(
        () => {
          // Ignore when running outside Tauri or before command registration
        }
      );
    }
  }, [settings.closeToTray]);

  useEffect(() => {
    if (isTauriRuntime()) {
      invoke("set_widget_always_on_top", {
        enabled: settings.widgetAlwaysOnTop,
      }).catch(() => {
        // Ignore when running outside Tauri
      });
    }
  }, [settings.widgetAlwaysOnTop]);

  const updateSettings = useCallback((patch: Partial<DesktopSettings>) => {
    setSettings((prev) => {
      const next: DesktopSettings = {
        ...prev,
        ...patch,
        defaultCurrency:
          patch.defaultCurrency !== undefined
            ? normalizeCurrency(patch.defaultCurrency)
            : prev.defaultCurrency,
        language:
          patch.language !== undefined
            ? normalizeLanguage(patch.language)
            : prev.language,
        theme:
          patch.theme !== undefined ? normalizeTheme(patch.theme) : prev.theme,
        lightTheme:
          patch.lightTheme !== undefined
            ? normalizeLightTheme(patch.lightTheme)
            : prev.lightTheme,
        darkTheme:
          patch.darkTheme !== undefined
            ? normalizeDarkTheme(patch.darkTheme)
            : prev.darkTheme,
        startDayOfMonth:
          patch.startDayOfMonth !== undefined
            ? clampStartDay(patch.startDayOfMonth)
            : prev.startDayOfMonth,
        autoRefreshMinutes:
          patch.autoRefreshMinutes !== undefined
            ? normalizeAutoRefresh(patch.autoRefreshMinutes)
            : prev.autoRefreshMinutes,
        widgetLayout:
          patch.widgetLayout !== undefined
            ? normalizeWidgetLayout(patch.widgetLayout)
            : prev.widgetLayout,
      };
      saveSettings(next);
      void emitCrossWindow("ivy:settings-changed", { settings: next });
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    const fresh = { ...DEFAULT_SETTINGS };
    setSettings(fresh);
    saveSettings(fresh);
    void emitCrossWindow("ivy:settings-changed", { settings: fresh });
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      resolvedDark,
      updateSettings,
      resetSettings,
    }),
    [settings, resolvedDark, updateSettings, resetSettings]
  );

  return createElement(SettingsContext.Provider, { value }, children);
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used inside SettingsProvider.");
  }
  return ctx;
}
