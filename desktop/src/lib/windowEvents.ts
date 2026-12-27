import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { TxType } from "@/lib/actions";

export type WindowRole = "main" | "widget";

export interface QuickTxDraft {
  type: TxType;
  amountRaw: string;
  toAmountRaw?: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  title?: string;
}

export interface DataChangedPayload {
  senderWindow?: WindowRole;
  reason: "tx-created" | "tx-updated" | "sync" | "mutation";
  lastSyncedAt?: string;
}

export interface SettingsChangedPayload {
  senderWindow?: WindowRole;
  settings: unknown;
}

export interface AuthChangedPayload {
  senderWindow?: WindowRole;
  signedIn: boolean;
  onboarded: boolean;
}

export interface WidgetPosition {
  x: number;
  y: number;
}

const BROADCAST_CHANNEL_NAME = "ivy-wallet-sync";
const WIDGET_POS_KEY = "ivy-desktop-widget-pos";
const WIDGET_LAST_ACCOUNT_KEY = "ivy-desktop-widget-last-account";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isWidgetWindow(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("window") === "widget";
}

export function getWindowRole(): WindowRole {
  return isWidgetWindow() ? "widget" : "main";
}

let sharedChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  }
  return sharedChannel;
}

export async function emitCrossWindow<T extends object>(
  eventName: string,
  payload: T
): Promise<void> {
  const stamped = { ...payload, senderWindow: getWindowRole() };
  if (isTauriRuntime()) {
    try {
      await emit(eventName, stamped);
      return;
    } catch {
      // Fallback to BroadcastChannel if Tauri emit fails in dev preview
    }
  }
  getBroadcastChannel()?.postMessage({ eventName, payload: stamped });
}

export function listenCrossWindow<T>(
  eventName: string,
  handler: (payload: T) => void,
  options?: { ignoreSelf?: boolean }
): () => void {
  const ignoreSelf = options?.ignoreSelf ?? true;
  const selfRole = getWindowRole();

  const shouldHandle = (payload: unknown): payload is T => {
    if (!ignoreSelf) return true;
    if (
      payload &&
      typeof payload === "object" &&
      "senderWindow" in payload &&
      (payload as { senderWindow?: WindowRole }).senderWindow === selfRole
    ) {
      return false;
    }
    return true;
  };

  if (isTauriRuntime()) {
    let active = true;
    let unlisten: UnlistenFn | null = null;
    listen<T>(eventName, (event) => {
      if (!active) return;
      if (shouldHandle(event.payload)) {
        handler(event.payload);
      }
    })
      .then((fn) => {
        if (!active) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {
        // Ignore listener registration errors outside Tauri runtime
      });

    return () => {
      active = false;
      if (unlisten) {
        unlisten();
        unlisten = null;
      }
    };
  }

  const channel = getBroadcastChannel();
  if (!channel) return () => {};

  const onMessage = (event: MessageEvent) => {
    const data = event.data as { eventName?: string; payload?: unknown } | null;
    if (!data || data.eventName !== eventName) return;
    if (shouldHandle(data.payload)) {
      handler(data.payload);
    }
  };
  channel.addEventListener("message", onMessage);
  return () => channel.removeEventListener("message", onMessage);
}

export function loadWidgetPosition(): WidgetPosition | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(WIDGET_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WidgetPosition>;
    if (
      typeof parsed.x === "number" &&
      Number.isFinite(parsed.x) &&
      typeof parsed.y === "number" &&
      Number.isFinite(parsed.y)
    ) {
      return { x: Math.round(parsed.x), y: Math.round(parsed.y) };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveWidgetPosition(pos: WidgetPosition | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!pos) {
      window.localStorage.removeItem(WIDGET_POS_KEY);
      return;
    }
    window.localStorage.setItem(
      WIDGET_POS_KEY,
      JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadWidgetLastAccountId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(WIDGET_LAST_ACCOUNT_KEY) || null;
  } catch {
    return null;
  }
}

export function saveWidgetLastAccountId(accountId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!accountId) {
      window.localStorage.removeItem(WIDGET_LAST_ACCOUNT_KEY);
      return;
    }
    window.localStorage.setItem(WIDGET_LAST_ACCOUNT_KEY, accountId);
  } catch {
    // Ignore storage quota errors
  }
}
