import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database.types";
import { isCloudSessionActive } from "@/lib/supabase";
import {
  localGetAllActive,
  localGetFullBackupBundle,
  localGetTableCounts,
} from "@/lib/localDb";

export type DataStorageMode = "cloud" | "local";

async function resolveMode(mode?: DataStorageMode): Promise<DataStorageMode> {
  if (mode) return mode;
  return (await isCloudSessionActive()) ? "cloud" : "local";
}

export async function fetchAllActiveRows<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const all: T[] = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

export async function fetchAllActiveTransactions(
  supabase: SupabaseClient<Database>,
  mode?: DataStorageMode
): Promise<Tables<"transactions">[]> {
  if ((await resolveMode(mode)) === "local") {
    const rows = await localGetAllActive("transactions");
    rows.sort((a, b) => {
      if (!a.date_time && !b.date_time) return 0;
      if (!a.date_time) return 1;
      if (!b.date_time) return -1;
      return b.date_time.localeCompare(a.date_time);
    });
    return rows;
  }

  return fetchAllActiveRows((from, to) =>
    supabase
      .from("transactions")
      .select("*")
      .is("deleted_at", null)
      .order("date_time", { ascending: false, nullsFirst: false })
      .range(from, to)
  );
}

export interface FullBackupBundle {
  accounts: Tables<"accounts">[];
  categories: Tables<"categories">[];
  budgets: Tables<"budgets">[];
  planned_payment_rules: Tables<"planned_payment_rules">[];
  loans: Tables<"loans">[];
  loan_records: Tables<"loan_records">[];
  tags: Tables<"tags">[];
  tags_association: Tables<"tags_association">[];
  exchange_rates: Tables<"exchange_rates">[];
  transactions: Tables<"transactions">[];
}

export async function fetchFullBackupData(
  supabase: SupabaseClient<Database>,
  mode?: DataStorageMode
): Promise<FullBackupBundle> {
  if ((await resolveMode(mode)) === "local") {
    return localGetFullBackupBundle();
  }

  const [
    accounts,
    categories,
    budgets,
    planned_payment_rules,
    loans,
    loan_records,
    tags,
    tags_association,
    exchange_rates,
    transactions,
  ] = await Promise.all([
    fetchAllActiveRows((from, to) =>
      supabase
        .from("accounts")
        .select("*")
        .is("deleted_at", null)
        .order("order_num", { ascending: true })
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("categories")
        .select("*")
        .is("deleted_at", null)
        .order("order_num", { ascending: true })
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("budgets")
        .select("*")
        .is("deleted_at", null)
        .order("order_id", { ascending: true })
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("planned_payment_rules")
        .select("*")
        .is("deleted_at", null)
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("loans")
        .select("*")
        .is("deleted_at", null)
        .order("order_num", { ascending: true })
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("loan_records")
        .select("*")
        .is("deleted_at", null)
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("tags")
        .select("*")
        .is("deleted_at", null)
        .order("order_num", { ascending: true })
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("tags_association")
        .select("*")
        .is("deleted_at", null)
        .range(from, to)
    ),
    fetchAllActiveRows((from, to) =>
      supabase
        .from("exchange_rates")
        .select("*")
        .is("deleted_at", null)
        .range(from, to)
    ),
    fetchAllActiveTransactions(supabase),
  ]);

  return {
    accounts,
    categories,
    budgets,
    planned_payment_rules,
    loans,
    loan_records,
    tags,
    tags_association,
    exchange_rates,
    transactions,
  };
}

export interface WalletDataBundle {
  accounts: Tables<"accounts">[];
  categories: Tables<"categories">[];
  budgets: Tables<"budgets">[];
  tags: Tables<"tags">[];
  transactions: Tables<"transactions">[];
  txTagsMap: Record<string, string[]>;
}

export interface WidgetMetaBundle {
  accounts: Tables<"accounts">[];
  categories: Tables<"categories">[];
}

export interface WidgetSummaryBundle extends WidgetMetaBundle {
  transactions: Tables<"transactions">[];
}

export async function fetchWidgetMeta(
  supabase: SupabaseClient<Database>,
  mode?: DataStorageMode
): Promise<WidgetMetaBundle> {
  if ((await resolveMode(mode)) === "local") {
    const [accounts, categories] = await Promise.all([
      localGetAllActive("accounts"),
      localGetAllActive("categories"),
    ]);
    accounts.sort((a, b) => (a.order_num ?? 0) - (b.order_num ?? 0));
    categories.sort((a, b) => (a.order_num ?? 0) - (b.order_num ?? 0));
    return { accounts, categories };
  }

  const [accountsRes, categoriesRes] = await Promise.all([
    supabase
      .from("accounts")
      .select("*")
      .is("deleted_at", null)
      .order("order_num", { ascending: true }),
    supabase
      .from("categories")
      .select("*")
      .is("deleted_at", null)
      .order("order_num", { ascending: true }),
  ]);

  if (accountsRes.error) throw accountsRes.error;
  if (categoriesRes.error) throw categoriesRes.error;

  return {
    accounts: accountsRes.data ?? [],
    categories: categoriesRes.data ?? [],
  };
}

export async function fetchWidgetSummary(
  supabase: SupabaseClient<Database>,
  mode?: DataStorageMode
): Promise<WidgetSummaryBundle> {
  const resolved = await resolveMode(mode);
  const [meta, transactions] = await Promise.all([
    fetchWidgetMeta(supabase, resolved),
    fetchAllActiveTransactions(supabase, resolved),
  ]);
  return {
    ...meta,
    transactions,
  };
}

export async function fetchWalletBundle(
  supabase: SupabaseClient<Database>,
  mode?: DataStorageMode
): Promise<WalletDataBundle> {
  if ((await resolveMode(mode)) === "local") {
    const localBundle = await localGetFullBackupBundle();
    const txTagsMap: Record<string, string[]> = {};
    for (const row of localBundle.tags_association) {
      if (!txTagsMap[row.associated_id]) txTagsMap[row.associated_id] = [];
      txTagsMap[row.associated_id].push(row.tag_id);
    }
    return {
      accounts: localBundle.accounts,
      categories: localBundle.categories,
      budgets: localBundle.budgets,
      tags: localBundle.tags,
      transactions: localBundle.transactions,
      txTagsMap,
    };
  }

  const [accountsRes, categoriesRes, budgetsRes, tagsRes, tagAssocRes, transactions] =
    await Promise.all([
      supabase
        .from("accounts")
        .select("*")
        .is("deleted_at", null)
        .order("order_num", { ascending: true }),
      supabase
        .from("categories")
        .select("*")
        .is("deleted_at", null)
        .order("order_num", { ascending: true }),
      supabase
        .from("budgets")
        .select("*")
        .is("deleted_at", null)
        .order("order_id", { ascending: true }),
      supabase
        .from("tags")
        .select("*")
        .is("deleted_at", null)
        .order("order_num", { ascending: true }),
      supabase
        .from("tags_association")
        .select("tag_id, associated_id")
        .is("deleted_at", null),
      fetchAllActiveTransactions(supabase),
    ]);

  if (accountsRes.error) throw accountsRes.error;
  if (categoriesRes.error) throw categoriesRes.error;
  if (budgetsRes.error) throw budgetsRes.error;
  if (tagsRes.error) throw tagsRes.error;
  if (tagAssocRes.error) throw tagAssocRes.error;

  const txTagsMap: Record<string, string[]> = {};
  for (const row of tagAssocRes.data ?? []) {
    if (!txTagsMap[row.associated_id]) txTagsMap[row.associated_id] = [];
    txTagsMap[row.associated_id].push(row.tag_id);
  }

  return {
    accounts: accountsRes.data ?? [],
    categories: categoriesRes.data ?? [],
    budgets: budgetsRes.data ?? [],
    tags: tagsRes.data ?? [],
    transactions,
    txTagsMap,
  };
}

export interface CloudTableCounts {
  accounts: number;
  categories: number;
  transactions: number;
  budgets: number;
  planned_payment_rules: number;
  loans: number;
  loan_records: number;
  tags: number;
  tags_association: number;
  exchange_rates: number;
}

export async function fetchAllTableCounts(
  supabase: SupabaseClient<Database>,
  mode?: DataStorageMode
): Promise<CloudTableCounts> {
  if ((await resolveMode(mode)) === "local") {
    return localGetTableCounts();
  }

  const [
    accounts,
    categories,
    transactions,
    budgets,
    planned_payment_rules,
    loans,
    loan_records,
    tags,
    tags_association,
    exchange_rates,
  ] = await Promise.all([
    supabase
      .from("accounts")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("categories")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("transactions")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("budgets")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("planned_payment_rules")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("loans")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("loan_records")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("tags")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("tags_association")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("exchange_rates")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
  ]);

  const responses = [
    accounts,
    categories,
    transactions,
    budgets,
    planned_payment_rules,
    loans,
    loan_records,
    tags,
    tags_association,
    exchange_rates,
  ];
  for (const res of responses) {
    if (res.error) throw res.error;
  }

  return {
    accounts: accounts.count ?? 0,
    categories: categories.count ?? 0,
    transactions: transactions.count ?? 0,
    budgets: budgets.count ?? 0,
    planned_payment_rules: planned_payment_rules.count ?? 0,
    loans: loans.count ?? 0,
    loan_records: loan_records.count ?? 0,
    tags: tags.count ?? 0,
    tags_association: tags_association.count ?? 0,
    exchange_rates: exchange_rates.count ?? 0,
  };
}
