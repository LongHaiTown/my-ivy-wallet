import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const rawKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as
  | string
  | undefined;

const supabaseUrl = rawUrl?.trim() ?? "";
const supabaseKey = rawKey?.trim() ?? "";

export const SUPABASE_URL = supabaseUrl;
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

const isWidgetMode =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("window") === "widget";

export const supabase = createClient<Database>(
  isSupabaseConfigured ? supabaseUrl : "https://offline.local.invalid",
  isSupabaseConfigured ? supabaseKey : "offline-placeholder-key",
  {
    auth: {
      persistSession: isSupabaseConfigured,
      // Only main window owns background token rotation to prevent dual-WebView refresh races
      autoRefreshToken: isSupabaseConfigured && !isWidgetMode,
      detectSessionInUrl: false,
    },
  }
);

export async function isCloudSessionActive(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return Boolean(session);
  } catch {
    return false;
  }
}
