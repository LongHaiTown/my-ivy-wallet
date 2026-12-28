import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database, Tables } from "./types/database.types.js";

// Load .env from mcp-server root (if present) without polluting stdout
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, "..", ".env");
dotenv.config({ path: ENV_PATH, quiet: true });

export type TypedSupabaseClient = SupabaseClient<Database>;
export type AccountRow = Tables<"accounts">;
export type CategoryRow = Tables<"categories">;
export type TagRow = Tables<"tags">;
export type TagAssociationRow = Tables<"tags_association">;
export type BudgetRow = Tables<"budgets">;
export type TransactionRow = Tables<"transactions">;

export interface AuthedContext {
  client: TypedSupabaseClient;
  userId: string;
}

export interface WalletSnapshot {
  accounts: AccountRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  tagAssociations: TagAssociationRow[];
  budgets: BudgetRow[];
  transactions: TransactionRow[];
}

let cachedClient: TypedSupabaseClient | null = null;
let cachedUserId: string | null = null;
let cachedExpiresAtSec = 0;

function requireEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(
      `Missing required environment variable "${name}". Configure SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_EMAIL, and SUPABASE_PASSWORD.`
    );
  }
  return val;
}

/**
 * Returns an authenticated Supabase client using Email/Password JWT + RLS.
 * Lazily signs in on first tool call and automatically refreshes expired sessions.
 */
export async function getAuthedContext(): Promise<AuthedContext> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedClient && cachedUserId && cachedExpiresAtSec - 60 > nowSec) {
    return { client: cachedClient, userId: cachedUserId };
  }

  // Re-read .env on (re)authentication so local edits take effect without server restart
  dotenv.config({ path: ENV_PATH, override: true, quiet: true });

  const url = requireEnv("SUPABASE_URL");
  const anonKey = requireEnv("SUPABASE_ANON_KEY");
  const email = requireEnv("SUPABASE_EMAIL");
  const password = requireEnv("SUPABASE_PASSWORD");

  if (!cachedClient) {
    cachedClient = createClient<Database>(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: true,
      },
    });
  }

  // Try refreshing existing session first if we had one
  if (cachedUserId) {
    const { data: refreshed, error: refreshErr } =
      await cachedClient.auth.refreshSession();
    if (!refreshErr && refreshed.session && refreshed.user) {
      cachedUserId = refreshed.user.id;
      cachedExpiresAtSec = refreshed.session.expires_at ?? nowSec + 3000;
      return { client: cachedClient, userId: cachedUserId };
    }
  }

  const { data, error } = await cachedClient.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session || !data.user) {
    throw new Error(
      `Supabase authentication failed: ${error?.message ?? "No session returned"}`
    );
  }

  cachedUserId = data.user.id;
  cachedExpiresAtSec = data.session.expires_at ?? nowSec + 3000;
  return { client: cachedClient, userId: cachedUserId };
}

const PAGE_SIZE = 1000;

async function fetchAllActiveRows<
  TTable extends
    | "accounts"
    | "categories"
    | "tags"
    | "tags_association"
    | "budgets"
    | "transactions"
>(
  client: TypedSupabaseClient,
  table: TTable,
  orderColumn?: string
): Promise<Tables<TTable>[]> {
  const results: Tables<TTable>[] = [];
  let from = 0;

  while (true) {
    let query = client
      .from(table)
      .select("*")
      .is("deleted_at", null)
      .range(from, from + PAGE_SIZE - 1);

    if (orderColumn) {
      query = query.order(orderColumn, { ascending: true });
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to fetch ${table}: ${error.message}`);
    }

    const batch = (data ?? []) as unknown as Tables<TTable>[];
    results.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return results;
}

/**
 * Loads all active (deleted_at IS NULL) wallet tables with full pagination
 * so large transaction histories (>1,000 rows) are never truncated.
 */
export async function loadWalletSnapshot(
  ctx: AuthedContext
): Promise<WalletSnapshot> {
  const [accounts, categories, tags, tagAssociations, budgets, transactions] =
    await Promise.all([
      fetchAllActiveRows(ctx.client, "accounts", "order_num"),
      fetchAllActiveRows(ctx.client, "categories", "order_num"),
      fetchAllActiveRows(ctx.client, "tags", "order_num"),
      fetchAllActiveRows(ctx.client, "tags_association"),
      fetchAllActiveRows(ctx.client, "budgets", "order_id"),
      fetchAllActiveRows(ctx.client, "transactions", "date_time"),
    ]);

  return {
    accounts,
    categories,
    tags,
    tagAssociations,
    budgets,
    transactions,
  };
}
