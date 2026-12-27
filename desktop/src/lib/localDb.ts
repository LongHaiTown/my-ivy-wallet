import type { Database, Tables } from "@/types/database.types";
import type { CloudTableCounts, FullBackupBundle } from "@/lib/queries";
import { hexToArgbInt } from "@/lib/format";

export const LOCAL_USER_ID = "local";

const DB_NAME = "my-ivy-wallet-local-db";
const DB_VERSION = 1;
const ONBOARDED_KEY = "ivy-desktop-onboarded";

export type TableName = keyof Database["public"]["Tables"];
export type SinglePkTable = Exclude<
  TableName,
  "tags_association" | "exchange_rates"
>;

const SINGLE_PK_TABLES: SinglePkTable[] = [
  "accounts",
  "categories",
  "tags",
  "planned_payment_rules",
  "loans",
  "loan_records",
  "budgets",
  "transactions",
];

const ALL_TABLES: TableName[] = [
  ...SINGLE_PK_TABLES,
  "tags_association",
  "exchange_rates",
];

export function isDesktopOnboarded(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(ONBOARDED_KEY) === "true";
  } catch {
    return false;
  }
}

export function setDesktopOnboarded(value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (value) {
      window.localStorage.setItem(ONBOARDED_KEY, "true");
    } else {
      window.localStorage.removeItem(ONBOARDED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new Error("Trình duyệt/WebView hiện tại không hỗ trợ IndexedDB.")
    );
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      for (const table of SINGLE_PK_TABLES) {
        if (!db.objectStoreNames.contains(table)) {
          db.createObjectStore(table, { keyPath: "id" });
        }
      }
      if (!db.objectStoreNames.contains("tags_association")) {
        db.createObjectStore("tags_association", {
          keyPath: ["tag_id", "associated_id"],
        });
      }
      if (!db.objectStoreNames.contains("exchange_rates")) {
        db.createObjectStore("exchange_rates", {
          keyPath: ["base_currency", "currency"],
        });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error("Không thể mở IndexedDB cục bộ."));
    };
  });

  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Lỗi truy vấn IndexedDB."));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Lỗi giao dịch IndexedDB."));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Giao dịch IndexedDB bị hủy."));
  });
}

export async function localGetAllActive<K extends TableName>(
  table: K
): Promise<Tables<K>[]> {
  const db = await openDb();
  const tx = db.transaction(table, "readonly");
  const store = tx.objectStore(table);
  const rows = (await requestToPromise(store.getAll())) as Tables<K>[];
  await transactionDone(tx);
  return rows.filter((r) => r.deleted_at === null || r.deleted_at === undefined);
}

export async function localGetById<K extends SinglePkTable>(
  table: K,
  id: string
): Promise<Tables<K> | undefined> {
  const db = await openDb();
  const tx = db.transaction(table, "readonly");
  const store = tx.objectStore(table);
  const row = (await requestToPromise(store.get(id))) as Tables<K> | undefined;
  await transactionDone(tx);
  return row;
}

export async function localPutMany<K extends TableName>(
  table: K,
  rows: Tables<K>[]
): Promise<void> {
  if (rows.length === 0) return;
  const db = await openDb();
  const tx = db.transaction(table, "readwrite");
  const store = tx.objectStore(table);
  for (const row of rows) {
    store.put(row);
  }
  await transactionDone(tx);
}

export async function localPutOne<K extends TableName>(
  table: K,
  row: Tables<K>
): Promise<void> {
  return localPutMany(table, [row]);
}

export async function localSoftDeleteById<K extends SinglePkTable>(
  table: K,
  id: string,
  nowIso: string
): Promise<void> {
  const existing = await localGetById(table, id);
  if (!existing) return;
  const updated: Tables<K> = {
    ...existing,
    deleted_at: nowIso,
    updated_at: nowIso,
  };
  await localPutOne(table, updated);
}

export async function localSoftDeleteTxTags(
  txId: string,
  tagIds: string[] | null,
  nowIso: string
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("tags_association", "readwrite");
  const store = tx.objectStore("tags_association");
  const all = (await requestToPromise(
    store.getAll()
  )) as Tables<"tags_association">[];
  const filterSet = tagIds ? new Set(tagIds) : null;

  for (const row of all) {
    if (row.associated_id !== txId || row.deleted_at !== null) continue;
    if (filterSet && !filterSet.has(row.tag_id)) continue;
    store.put({
      ...row,
      deleted_at: nowIso,
      updated_at: nowIso,
    });
  }

  await transactionDone(tx);
}

export async function localSoftDeleteAll(nowIso: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(ALL_TABLES, "readwrite");

  for (const table of ALL_TABLES) {
    const store = tx.objectStore(table);
    const all = (await requestToPromise(store.getAll())) as {
      deleted_at: string | null;
      updated_at: string;
    }[];
    for (const row of all) {
      if (row.deleted_at === null || row.deleted_at === undefined) {
        store.put({
          ...row,
          deleted_at: nowIso,
          updated_at: nowIso,
        });
      }
    }
  }

  await transactionDone(tx);
}

export async function localGetTableCounts(): Promise<CloudTableCounts> {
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
    localGetAllActive("accounts"),
    localGetAllActive("categories"),
    localGetAllActive("transactions"),
    localGetAllActive("budgets"),
    localGetAllActive("planned_payment_rules"),
    localGetAllActive("loans"),
    localGetAllActive("loan_records"),
    localGetAllActive("tags"),
    localGetAllActive("tags_association"),
    localGetAllActive("exchange_rates"),
  ]);

  return {
    accounts: accounts.length,
    categories: categories.length,
    transactions: transactions.length,
    budgets: budgets.length,
    planned_payment_rules: planned_payment_rules.length,
    loans: loans.length,
    loan_records: loan_records.length,
    tags: tags.length,
    tags_association: tags_association.length,
    exchange_rates: exchange_rates.length,
  };
}

export async function localGetFullBackupBundle(): Promise<FullBackupBundle> {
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
    localGetAllActive("accounts"),
    localGetAllActive("categories"),
    localGetAllActive("budgets"),
    localGetAllActive("planned_payment_rules"),
    localGetAllActive("loans"),
    localGetAllActive("loan_records"),
    localGetAllActive("tags"),
    localGetAllActive("tags_association"),
    localGetAllActive("exchange_rates"),
    localGetAllActive("transactions"),
  ]);

  accounts.sort((a, b) => a.order_num - b.order_num);
  categories.sort((a, b) => a.order_num - b.order_num);
  budgets.sort((a, b) => a.order_id - b.order_id);
  loans.sort((a, b) => a.order_num - b.order_num);
  tags.sort((a, b) => a.order_num - b.order_num);
  transactions.sort((a, b) => {
    if (!a.date_time && !b.date_time) return 0;
    if (!a.date_time) return 1;
    if (!b.date_time) return -1;
    return b.date_time.localeCompare(a.date_time);
  });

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

export async function localHasAnyActiveData(): Promise<boolean> {
  const counts = await localGetTableCounts();
  return Object.values(counts).some((n) => n > 0);
}

export async function seedStarterLocalData(
  defaultCurrency: string
): Promise<void> {
  const [existingAcc, existingCat] = await Promise.all([
    localGetAllActive("accounts"),
    localGetAllActive("categories"),
  ]);
  if (existingAcc.length > 0 || existingCat.length > 0) return;

  const currency = (defaultCurrency || "VND").trim().toUpperCase();
  const nowIso = new Date().toISOString();

  const starterAccounts: Tables<"accounts">[] = [
    {
      id: crypto.randomUUID(),
      user_id: LOCAL_USER_ID,
      name: "Tiền mặt",
      currency,
      color: hexToArgbInt("#12B880"),
      icon: "cash",
      order_num: 0,
      include_in_balance: true,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: crypto.randomUUID(),
      user_id: LOCAL_USER_ID,
      name: "Ngân hàng",
      currency,
      color: hexToArgbInt("#5C3DF5"),
      icon: "bank",
      order_num: 1,
      include_in_balance: true,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const starterCategories: Tables<"categories">[] = [
    { name: "Ăn uống", color: "#12B880", icon: "fooddrink" },
    { name: "Di chuyển", color: "#F5D018", icon: "transport" },
    { name: "Hóa đơn", color: "#F57A3D", icon: "bills" },
    { name: "Mua sắm", color: "#3193F5", icon: "shopping" },
    { name: "Giải trí", color: "#F53D99", icon: "game" },
    { name: "Lương", color: "#5C3DF5", icon: "work" },
  ].map((c, idx) => ({
    id: crypto.randomUUID(),
    user_id: LOCAL_USER_ID,
    name: c.name,
    color: hexToArgbInt(c.color),
    icon: c.icon,
    order_num: idx,
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  }));

  await Promise.all([
    localPutMany("accounts", starterAccounts),
    localPutMany("categories", starterCategories),
  ]);
}
