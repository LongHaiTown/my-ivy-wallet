import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { isCloudSessionActive, supabase } from "@/lib/supabase";
import { softDeleteAllUserData } from "@/lib/actions";
import {
  fetchFullBackupData,
  type CloudTableCounts,
} from "@/lib/queries";
import {
  LOCAL_USER_ID,
  localGetFullBackupBundle,
  localPutMany,
  localSoftDeleteAll,
} from "@/lib/localDb";
import type { Tables, TablesInsert } from "@/types/database.types";
import { hexToArgbInt } from "@/lib/format";
import { IVY_COLOR_PRESETS } from "@/components/IvyIcon";
import { decodeTextBytes, extractJsonFromZipBytes } from "@/lib/zipFallback";

export type ImportFormat =
  | "ANDROID_BACKUP_JSON"
  | "DESKTOP_CLOUD_JSON"
  | "CSV_IVY_ANDROID"
  | "CSV_DESKTOP";

export type ImportMode = "merge" | "replace";

export interface ImportWarning {
  code: string;
  message: string;
  count?: number;
}

export interface SkippedRow {
  table: string;
  identifier: string;
  reason: string;
}

export interface NormalizedImportPayload {
  accounts: Omit<TablesInsert<"accounts">, "user_id">[];
  categories: Omit<TablesInsert<"categories">, "user_id">[];
  tags: Omit<TablesInsert<"tags">, "user_id">[];
  exchange_rates: Omit<TablesInsert<"exchange_rates">, "user_id">[];
  planned_payment_rules: Omit<
    TablesInsert<"planned_payment_rules">,
    "user_id"
  >[];
  loans: Omit<TablesInsert<"loans">, "user_id">[];
  loan_records: Omit<TablesInsert<"loan_records">, "user_id">[];
  budgets: Omit<TablesInsert<"budgets">, "user_id">[];
  transactions: Omit<TablesInsert<"transactions">, "user_id">[];
  tags_association: Omit<TablesInsert<"tags_association">, "user_id">[];
}

export interface ImportPreview {
  fileName: string;
  detectedFormat: ImportFormat;
  counts: CloudTableCounts;
  newEntities: {
    accounts: number;
    categories: number;
    tags: number;
  };
  warnings: ImportWarning[];
  skippedRows: SkippedRow[];
  sampleTransactions: {
    dateTime: string | null;
    type: string;
    amount: number;
    title: string;
    accountName: string;
    categoryName: string;
  }[];
  payload: NormalizedImportPayload;
}

export interface ImportProgress {
  percent: number;
  stage: string;
}

export interface ImportExecutionResult {
  ok: boolean;
  importedCounts: CloudTableCounts;
  skippedCount: number;
  errors: string[];
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isUuid(val: unknown): val is string {
  return typeof val === "string" && UUID_REGEX.test(val.trim());
}

export function parseNumberSafe(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return 0;
    // Remove thousands-separator commas when formatted as e.g. 1,250,000.50
    const normalized = /,\d{3}(?!\d)/.test(trimmed)
      ? trimmed.replace(/,/g, "")
      : trimmed;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : 0;
  }
  return 0;
}

export function toIsoTimestamp(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") {
    if (!Number.isFinite(val) || val <= 0) return null;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const ms = Number(trimmed);
      if (!Number.isFinite(ms) || ms <= 0) return null;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    const normalized = trimmed.includes(" ") && !trimmed.includes("T")
      ? trimmed.replace(" ", "T")
      : trimmed;
    const parsed = Date.parse(normalized);
    if (Number.isNaN(parsed)) return null;
    return new Date(parsed).toISOString();
  }
  return null;
}

export function parseUuidList(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val
      .map((x) => (typeof x === "string" ? x.trim() : ""))
      .filter((x) => isUuid(x));
  }
  if (typeof val === "string") {
    return val
      .split(",")
      .map((x) => x.trim())
      .filter((x) => isUuid(x));
  }
  return [];
}

function deterministicColorInt(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const preset =
    IVY_COLOR_PRESETS[Math.abs(hash) % IVY_COLOR_PRESETS.length];
  return hexToArgbInt(preset?.hex ?? "#5C3DF5");
}

export async function readImportFileObject(
  file: File
): Promise<{ fileName: string; content: string }> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const isZip =
    file.name.toLowerCase().endsWith(".zip") ||
    (bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      bytes[2] === 0x03 &&
      bytes[3] === 0x04);

  const content = isZip
    ? await extractJsonFromZipBytes(bytes)
    : decodeTextBytes(bytes);

  return { fileName: file.name, content };
}

export async function pickAndReadImportFile(): Promise<{
  fileName: string;
  content: string;
} | null> {
  if (isTauriRuntime()) {
    const selected = await open({
      multiple: false,
      filters: [
        { name: "Ivy Backup & CSV", extensions: ["zip", "json", "csv"] },
      ],
    });
    const filePath = Array.isArray(selected) ? selected[0] : selected;
    if (!filePath) return null;
    const content = await invoke<string>("read_import_file", {
      path: filePath,
    });
    const fileName = filePath.split(/[/\\]/).pop() ?? filePath;
    return { fileName, content };
  }

  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip,.json,.csv";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        resolve(await readImportFileObject(file));
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];

    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

type RawRecord = Record<string, unknown>;

function isSoftDeletedRaw(obj: RawRecord): boolean {
  if (obj.isDeleted === true || obj.is_deleted === true) return true;
  if (obj.deletedAt !== null && obj.deletedAt !== undefined) return true;
  if (obj.deleted_at !== null && obj.deleted_at !== undefined) return true;
  return false;
}

function asArray(val: unknown): RawRecord[] {
  if (!Array.isArray(val)) return [];
  return val.filter(
    (item): item is RawRecord => typeof item === "object" && item !== null
  );
}

function strOrNull(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const t = val.trim();
  return t.length > 0 ? t : null;
}

function normalizeTxType(val: unknown): "INCOME" | "EXPENSE" | "TRANSFER" {
  const upper = typeof val === "string" ? val.trim().toUpperCase() : "";
  if (upper === "INCOME" || upper === "TRANSFER" || upper === "EXPENSE") {
    return upper;
  }
  return "EXPENSE";
}

function normalizeLoanType(val: unknown): "BORROW" | "LEND" {
  const upper = typeof val === "string" ? val.trim().toUpperCase() : "";
  return upper === "BORROW" ? "BORROW" : "LEND";
}

function normalizeLoanRecordType(val: unknown): "DECREASE" | "INCREASE" {
  const upper = typeof val === "string" ? val.trim().toUpperCase() : "";
  return upper === "INCREASE" ? "INCREASE" : "DECREASE";
}

function normalizeIntervalType(
  val: unknown
): "DAY" | "WEEK" | "MONTH" | "YEAR" | null {
  const upper = typeof val === "string" ? val.trim().toUpperCase() : "";
  if (
    upper === "DAY" ||
    upper === "WEEK" ||
    upper === "MONTH" ||
    upper === "YEAR"
  ) {
    return upper;
  }
  return null;
}

function detectJsonFormat(root: RawRecord): "ANDROID_BACKUP_JSON" | "DESKTOP_CLOUD_JSON" {
  if (
    "loanRecords" in root ||
    "plannedPaymentRules" in root ||
    "tagAssociations" in root
  ) {
    return "ANDROID_BACKUP_JSON";
  }
  if (
    "loan_records" in root ||
    "planned_payment_rules" in root ||
    "tags_association" in root ||
    "exchange_rates" in root
  ) {
    return "DESKTOP_CLOUD_JSON";
  }

  const accounts = asArray(root.accounts);
  if (accounts.length > 0) {
    const first = accounts[0];
    if ("includeInBalance" in first || "orderNum" in first) {
      return "ANDROID_BACKUP_JSON";
    }
    if ("include_in_balance" in first || "order_num" in first) {
      return "DESKTOP_CLOUD_JSON";
    }
  }

  const txs = asArray(root.transactions);
  if (txs.length > 0) {
    const first = txs[0];
    if ("accountId" in first || "dateTime" in first) {
      return "ANDROID_BACKUP_JSON";
    }
    if ("account_id" in first || "date_time" in first) {
      return "DESKTOP_CLOUD_JSON";
    }
  }

  if ("accounts" in root || "categories" in root || "transactions" in root) {
    return "DESKTOP_CLOUD_JSON";
  }

  throw new Error(
    "File JSON không khớp cấu trúc Backup của Ivy Wallet (Android hoặc Desktop)."
  );
}

export function parseAndPrepareImport(
  fileName: string,
  content: string,
  existing: {
    accounts: Tables<"accounts">[];
    categories: Tables<"categories">[];
    tags: Tables<"tags">[];
  },
  options: {
    mode: ImportMode;
    mergeByName: boolean;
    defaultCurrency: string;
  }
): ImportPreview {
  const trimmed = content.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    throw new Error("File được chọn đang trống.");
  }

  const warnings: ImportWarning[] = [];
  const skippedRows: SkippedRow[] = [];

  let detectedFormat: ImportFormat;
  const rawPayload: NormalizedImportPayload = {
    accounts: [],
    categories: [],
    tags: [],
    exchange_rates: [],
    planned_payment_rules: [],
    loans: [],
    loan_records: [],
    budgets: [],
    transactions: [],
    tags_association: [],
  };
  let newEntities = { accounts: 0, categories: 0, tags: 0 };

  if (trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error("File JSON không hợp lệ (lỗi cú pháp JSON).");
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error("File JSON phải là đối tượng backup hợp lệ.");
    }

    const root = parsed as RawRecord;
    detectedFormat = detectJsonFormat(root);
    let skippedDeletedCount = 0;

    // 1. Accounts
    for (const r of asArray(root.accounts)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      const name = strOrNull(r.name) ?? "Tài khoản";
      rawPayload.accounts.push({
        id,
        name,
        currency: strOrNull(r.currency)?.toUpperCase() ?? null,
        color:
          typeof r.color === "number"
            ? Math.trunc(r.color)
            : deterministicColorInt(name),
        icon: strOrNull(r.icon),
        order_num: parseNumberSafe(r.order_num ?? r.orderNum),
        include_in_balance:
          typeof r.include_in_balance === "boolean"
            ? r.include_in_balance
            : typeof r.includeInBalance === "boolean"
              ? r.includeInBalance
              : true,
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 2. Categories
    for (const r of asArray(root.categories)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      const name = strOrNull(r.name) ?? "Danh mục";
      rawPayload.categories.push({
        id,
        name,
        color:
          typeof r.color === "number"
            ? Math.trunc(r.color)
            : deterministicColorInt(name),
        icon: strOrNull(r.icon),
        order_num: parseNumberSafe(r.order_num ?? r.orderNum),
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 3. Tags
    for (const r of asArray(root.tags)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      const name = strOrNull(r.name) ?? "Tag";
      rawPayload.tags.push({
        id,
        name,
        description: strOrNull(r.description),
        color:
          typeof r.color === "number"
            ? Math.trunc(r.color)
            : deterministicColorInt(name),
        icon: strOrNull(r.icon),
        order_num: parseNumberSafe(r.order_num ?? r.orderNum),
        creation_time:
          toIsoTimestamp(r.creation_time ?? r.creationTime) ??
          new Date().toISOString(),
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 4. Exchange Rates
    for (const r of asArray(root.exchange_rates ?? root.exchangeRates)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const base = strOrNull(r.base_currency ?? r.baseCurrency)?.toUpperCase();
      const curr = strOrNull(r.currency)?.toUpperCase();
      if (!base || !curr) continue;
      rawPayload.exchange_rates.push({
        base_currency: base,
        currency: curr,
        rate: parseNumberSafe(r.rate),
        manual_override:
          typeof r.manual_override === "boolean"
            ? r.manual_override
            : typeof r.manualOverride === "boolean"
              ? r.manualOverride
              : false,
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 5. Planned Payment Rules
    for (const r of asArray(
      root.planned_payment_rules ?? root.plannedPaymentRules
    )) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      const accountId = strOrNull(r.account_id ?? r.accountId) ?? "";
      rawPayload.planned_payment_rules.push({
        id,
        start_date: toIsoTimestamp(r.start_date ?? r.startDate),
        interval_n:
          typeof r.interval_n === "number"
            ? r.interval_n
            : typeof r.intervalN === "number"
              ? r.intervalN
              : null,
        interval_type: normalizeIntervalType(r.interval_type ?? r.intervalType),
        one_time:
          typeof r.one_time === "boolean"
            ? r.one_time
            : typeof r.oneTime === "boolean"
              ? r.oneTime
              : false,
        type: normalizeTxType(r.type),
        account_id: accountId,
        amount: parseNumberSafe(r.amount),
        category_id: strOrNull(r.category_id ?? r.categoryId),
        title: strOrNull(r.title),
        description: strOrNull(r.description),
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 6. Loans
    for (const r of asArray(root.loans)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      const name = strOrNull(r.name) ?? "Khoản vay";
      rawPayload.loans.push({
        id,
        name,
        amount: parseNumberSafe(r.amount),
        type: normalizeLoanType(r.type),
        color: typeof r.color === "number" ? Math.trunc(r.color) : 0,
        icon: strOrNull(r.icon),
        order_num: parseNumberSafe(r.order_num ?? r.orderNum),
        account_id: strOrNull(r.account_id ?? r.accountId),
        note: strOrNull(r.note),
        date_time: toIsoTimestamp(r.date_time ?? r.dateTime),
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 7. Loan Records
    for (const r of asArray(root.loan_records ?? root.loanRecords)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      const loanId = strOrNull(r.loan_id ?? r.loanId) ?? "";
      const dateTime =
        toIsoTimestamp(r.date_time ?? r.dateTime) ?? new Date().toISOString();
      const conv = r.converted_amount ?? r.convertedAmount;
      rawPayload.loan_records.push({
        id,
        loan_id: loanId,
        amount: parseNumberSafe(r.amount),
        note: strOrNull(r.note),
        date_time: dateTime,
        interest: typeof r.interest === "boolean" ? r.interest : false,
        account_id: strOrNull(r.account_id ?? r.accountId),
        converted_amount:
          conv !== null && conv !== undefined && conv !== ""
            ? parseNumberSafe(conv)
            : null,
        loan_record_type: normalizeLoanRecordType(
          r.loan_record_type ?? r.loanRecordType
        ),
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 8. Budgets
    for (const r of asArray(root.budgets)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      rawPayload.budgets.push({
        id,
        name: strOrNull(r.name) ?? "Ngân sách",
        amount: parseNumberSafe(r.amount),
        category_ids: parseUuidList(r.category_ids ?? r.categoryIdsSerialized),
        account_ids: parseUuidList(r.account_ids ?? r.accountIdsSerialized),
        order_id: parseNumberSafe(r.order_id ?? r.orderId),
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 9. Transactions
    for (const r of asArray(root.transactions)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const id = isUuid(r.id) ? r.id.trim() : crypto.randomUUID();
      const toAmt = r.to_amount ?? r.toAmount;
      rawPayload.transactions.push({
        id,
        account_id: strOrNull(r.account_id ?? r.accountId) ?? "",
        type: normalizeTxType(r.type),
        amount: parseNumberSafe(r.amount),
        to_account_id: strOrNull(r.to_account_id ?? r.toAccountId),
        to_amount:
          toAmt !== null && toAmt !== undefined && toAmt !== ""
            ? parseNumberSafe(toAmt)
            : null,
        title: strOrNull(r.title),
        description: strOrNull(r.description),
        date_time: toIsoTimestamp(r.date_time ?? r.dateTime),
        category_id: strOrNull(r.category_id ?? r.categoryId),
        due_date: toIsoTimestamp(r.due_date ?? r.dueDate),
        recurring_rule_id: strOrNull(
          r.recurring_rule_id ?? r.recurringRuleId
        ),
        paid_for_date_time: toIsoTimestamp(
          r.paid_for_date_time ?? r.paidForDateTime
        ),
        attachment_url: strOrNull(r.attachment_url ?? r.attachmentUrl),
        loan_id: strOrNull(r.loan_id ?? r.loanId),
        loan_record_id: strOrNull(r.loan_record_id ?? r.loanRecordId),
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    // 10. Tags Association
    for (const r of asArray(root.tags_association ?? root.tagAssociations)) {
      if (isSoftDeletedRaw(r)) {
        skippedDeletedCount++;
        continue;
      }
      const tagId = strOrNull(r.tag_id ?? r.tagId) ?? "";
      const associatedId = strOrNull(r.associated_id ?? r.associatedId) ?? "";
      rawPayload.tags_association.push({
        tag_id: tagId,
        associated_id: associatedId,
        created_at: toIsoTimestamp(r.created_at) ?? undefined,
      });
    }

    if (skippedDeletedCount > 0) {
      warnings.push({
        code: "DELETED_ROWS_SKIPPED",
        count: skippedDeletedCount,
        message: `Đã bỏ qua ${skippedDeletedCount} bản ghi đã bị xóa mềm trong file sao lưu.`,
      });
    }
  } else {
    // CSV branch (Ivy Android 15 cols OR Desktop 11 cols)
    const rows = parseCsv(trimmed);
    if (rows.length < 2) {
      throw new Error("File CSV không có dữ liệu giao dịch.");
    }

    const headerMap = new Map<string, number>();
    rows[0].forEach((col, idx) => {
      headerMap.set(col.trim().toLowerCase(), idx);
    });

    const isAndroidCsv =
      headerMap.has("account") &&
      headerMap.has("type") &&
      headerMap.has("amount") &&
      (headerMap.has("date") ||
        headerMap.has("transfer amount") ||
        headerMap.has("due date") ||
        headerMap.has("id"));

    const isDesktopCsv =
      headerMap.has("datetime") &&
      headerMap.has("type") &&
      headerMap.has("amount") &&
      headerMap.has("account");

    if (!isAndroidCsv && !isDesktopCsv) {
      throw new Error(
        "File CSV không đúng chuẩn Ivy Wallet (Android 15 cột hoặc Desktop 11 cột)."
      );
    }

    detectedFormat = isAndroidCsv ? "CSV_IVY_ANDROID" : "CSV_DESKTOP";

    const accByName = new Map<string, string>();
    const catByName = new Map<string, string>();
    const tagByName = new Map<string, string>();

    if (options.mode === "merge") {
      for (const a of existing.accounts) {
        accByName.set(a.name.trim().toLowerCase(), a.id);
      }
      for (const c of existing.categories) {
        catByName.set(c.name.trim().toLowerCase(), c.id);
      }
      for (const t of existing.tags) {
        tagByName.set(t.name.trim().toLowerCase(), t.id);
      }
    }

    let nextAccOrder = existing.accounts.length;
    let nextCatOrder = existing.categories.length;
    let nextTagOrder = existing.tags.length;

    const ensureAccount = (nameRaw: string, currencyRaw?: string | null) => {
      const name = nameRaw.trim() || "Mặc định";
      const key = name.toLowerCase();
      const found = accByName.get(key);
      if (found) return found;
      const id = crypto.randomUUID();
      accByName.set(key, id);
      newEntities.accounts++;
      rawPayload.accounts.push({
        id,
        name,
        currency:
          strOrNull(currencyRaw)?.toUpperCase() ??
          (options.defaultCurrency || "VND"),
        color: deterministicColorInt(name),
        icon: "account",
        order_num: nextAccOrder++,
        include_in_balance: true,
      });
      return id;
    };

    const ensureCategory = (nameRaw: string) => {
      const name = nameRaw.trim();
      if (!name) return null;
      const key = name.toLowerCase();
      const found = catByName.get(key);
      if (found) return found;
      const id = crypto.randomUUID();
      catByName.set(key, id);
      newEntities.categories++;
      rawPayload.categories.push({
        id,
        name,
        color: deterministicColorInt(name),
        icon: "category",
        order_num: nextCatOrder++,
      });
      return id;
    };

    const ensureTag = (nameRaw: string) => {
      const name = nameRaw.trim().replace(/^#/, "");
      if (!name) return null;
      const key = name.toLowerCase();
      const found = tagByName.get(key);
      if (found) return found;
      const id = crypto.randomUUID();
      tagByName.set(key, id);
      newEntities.tags++;
      rawPayload.tags.push({
        id,
        name,
        description: null,
        color: deterministicColorInt(name),
        icon: "tag",
        order_num: nextTagOrder++,
        creation_time: new Date().toISOString(),
      });
      return id;
    };

    const getCell = (r: string[], colName: string): string => {
      const idx = headerMap.get(colName);
      return idx !== undefined && idx < r.length ? r[idx].trim() : "";
    };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 1;
      const accName = getCell(r, "account");
      if (!accName) {
        skippedRows.push({
          table: "transactions",
          identifier: `Dòng CSV #${rowNum}`,
          reason: "Thiếu tên tài khoản (Account).",
        });
        continue;
      }

      const type = normalizeTxType(getCell(r, "type"));
      const currency = getCell(r, "currency") || options.defaultCurrency;
      const accountId = ensureAccount(accName, currency);
      const catName = getCell(r, "category");
      const categoryId =
        type === "TRANSFER" || !catName ? null : ensureCategory(catName);

      if (detectedFormat === "CSV_IVY_ANDROID") {
        const rawId = getCell(r, "id");
        const txId = isUuid(rawId) ? rawId : crypto.randomUUID();
        const dateTime = toIsoTimestamp(getCell(r, "date"));
        const dueDate = toIsoTimestamp(getCell(r, "due date"));
        const toAccName = getCell(r, "to account");
        const toCurrency = getCell(r, "receive currency") || currency;
        const toAccountId =
          type === "TRANSFER" && toAccName
            ? ensureAccount(toAccName, toCurrency)
            : null;

        const baseAmt = parseNumberSafe(getCell(r, "amount"));
        const transferAmt = parseNumberSafe(getCell(r, "transfer amount"));
        const receiveAmt = parseNumberSafe(getCell(r, "receive amount"));
        const finalAmt =
          type === "TRANSFER"
            ? transferAmt > 0
              ? transferAmt
              : baseAmt
            : baseAmt;

        if (finalAmt <= 0) {
          skippedRows.push({
            table: "transactions",
            identifier: `Dòng CSV #${rowNum}`,
            reason: "Số tiền giao dịch <= 0.",
          });
          continue;
        }

        rawPayload.transactions.push({
          id: txId,
          account_id: accountId,
          type,
          amount: finalAmt,
          to_account_id: toAccountId,
          to_amount:
            type === "TRANSFER"
              ? receiveAmt > 0
                ? receiveAmt
                : finalAmt
              : null,
          title: strOrNull(getCell(r, "title")),
          description: strOrNull(getCell(r, "description")),
          date_time: dateTime,
          due_date: dueDate,
          category_id: categoryId,
        });
      } else {
        const txId = crypto.randomUUID();
        const dateTime = toIsoTimestamp(getCell(r, "datetime"));
        const toAccName = getCell(r, "toaccount");
        const toAccountId =
          type === "TRANSFER" && toAccName
            ? ensureAccount(toAccName, currency)
            : null;
        const amt = parseNumberSafe(getCell(r, "amount"));
        const toAmtRaw = getCell(r, "toamount");

        if (amt <= 0) {
          skippedRows.push({
            table: "transactions",
            identifier: `Dòng CSV #${rowNum}`,
            reason: "Số tiền giao dịch <= 0.",
          });
          continue;
        }

        rawPayload.transactions.push({
          id: txId,
          account_id: accountId,
          type,
          amount: amt,
          to_account_id: toAccountId,
          to_amount:
            type === "TRANSFER"
              ? toAmtRaw
                ? parseNumberSafe(toAmtRaw)
                : amt
              : null,
          title: strOrNull(getCell(r, "title")),
          description: strOrNull(getCell(r, "description")),
          date_time: dateTime,
          category_id: categoryId,
        });

        const tagsRaw = getCell(r, "tags");
        if (tagsRaw) {
          for (const part of tagsRaw.split(";")) {
            const tagId = ensureTag(part);
            if (tagId) {
              rawPayload.tags_association.push({
                tag_id: tagId,
                associated_id: txId,
              });
            }
          }
        }
      }
    }
  }

  // Merge-by-name UUID remapping (for JSON backups in merge mode)
  const accRemap = new Map<string, string>();
  const catRemap = new Map<string, string>();
  const tagRemap = new Map<string, string>();

  if (
    options.mode === "merge" &&
    options.mergeByName &&
    (detectedFormat === "ANDROID_BACKUP_JSON" ||
      detectedFormat === "DESKTOP_CLOUD_JSON")
  ) {
    const existingAccMap = new Map(
      existing.accounts.map((a) => [a.name.trim().toLowerCase(), a.id])
    );
    const existingCatMap = new Map(
      existing.categories.map((c) => [c.name.trim().toLowerCase(), c.id])
    );
    const existingTagMap = new Map(
      existing.tags.map((t) => [t.name.trim().toLowerCase(), t.id])
    );

    let mergedNamesCount = 0;

    rawPayload.accounts = rawPayload.accounts.map((acc) => {
      const targetId = existingAccMap.get(acc.name.trim().toLowerCase());
      if (targetId && targetId !== acc.id) {
        accRemap.set(acc.id, targetId);
        mergedNamesCount++;
        return { ...acc, id: targetId };
      }
      return acc;
    });

    rawPayload.categories = rawPayload.categories.map((cat) => {
      const targetId = existingCatMap.get(cat.name.trim().toLowerCase());
      if (targetId && targetId !== cat.id) {
        catRemap.set(cat.id, targetId);
        mergedNamesCount++;
        return { ...cat, id: targetId };
      }
      return cat;
    });

    rawPayload.tags = rawPayload.tags.map((tag) => {
      const targetId = existingTagMap.get(tag.name.trim().toLowerCase());
      if (targetId && targetId !== tag.id) {
        tagRemap.set(tag.id, targetId);
        mergedNamesCount++;
        return { ...tag, id: targetId };
      }
      return tag;
    });

    if (mergedNamesCount > 0) {
      warnings.push({
        code: "NAME_MERGED",
        count: mergedNamesCount,
        message: `Đã ánh xạ ${mergedNamesCount} Tài khoản / Danh mục / Tag trùng tên với dữ liệu hiện có trên Cloud.`,
      });
    }
  }

  const remapAcc = (id: string | null | undefined) =>
    id ? accRemap.get(id) ?? id : null;
  const remapCat = (id: string | null | undefined) =>
    id ? catRemap.get(id) ?? id : null;
  const remapTag = (id: string) => tagRemap.get(id) ?? id;

  // Deduplicate tier-1 entities first
  const accMap = new Map<string, Omit<TablesInsert<"accounts">, "user_id">>();
  for (const a of rawPayload.accounts) accMap.set(a.id, a);
  const catMap = new Map<string, Omit<TablesInsert<"categories">, "user_id">>();
  for (const c of rawPayload.categories) catMap.set(c.id, c);
  const tagMap = new Map<string, Omit<TablesInsert<"tags">, "user_id">>();
  for (const t of rawPayload.tags) tagMap.set(t.id, t);
  const rateMap = new Map<
    string,
    Omit<TablesInsert<"exchange_rates">, "user_id">
  >();
  for (const er of rawPayload.exchange_rates) {
    rateMap.set(`${er.base_currency}::${er.currency}`, er);
  }

  const accounts = Array.from(accMap.values());
  const categories = Array.from(catMap.values());
  const tags = Array.from(tagMap.values());
  const exchange_rates = Array.from(rateMap.values());

  // Valid ID sets for FK sanitization
  const validAccountIds = new Set(accounts.map((a) => a.id));
  const validCategoryIds = new Set(categories.map((c) => c.id));
  const validTagIds = new Set(tags.map((t) => t.id));
  if (options.mode === "merge") {
    for (const a of existing.accounts) validAccountIds.add(a.id);
    for (const c of existing.categories) validCategoryIds.add(c.id);
    for (const t of existing.tags) validTagIds.add(t.id);
  }

  // Tier 2: planned_payment_rules, loans, budgets
  let orphanRuleCategories = 0;
  const ruleMap = new Map<
    string,
    Omit<TablesInsert<"planned_payment_rules">, "user_id">
  >();
  for (const r of rawPayload.planned_payment_rules) {
    const accountId = remapAcc(r.account_id) ?? "";
    if (!validAccountIds.has(accountId)) {
      skippedRows.push({
        table: "planned_payment_rules",
        identifier: r.title ?? r.id,
        reason: "account_id không tồn tại.",
      });
      continue;
    }
    let categoryId = remapCat(r.category_id);
    if (categoryId && !validCategoryIds.has(categoryId)) {
      categoryId = null;
      orphanRuleCategories++;
    }
    ruleMap.set(r.id, {
      ...r,
      account_id: accountId,
      category_id: categoryId,
    });
  }
  const planned_payment_rules = Array.from(ruleMap.values());
  const validRuleIds = new Set(planned_payment_rules.map((r) => r.id));

  let orphanLoanAccounts = 0;
  const loanMap = new Map<string, Omit<TablesInsert<"loans">, "user_id">>();
  for (const l of rawPayload.loans) {
    let accountId = remapAcc(l.account_id);
    if (accountId && !validAccountIds.has(accountId)) {
      accountId = null;
      orphanLoanAccounts++;
    }
    loanMap.set(l.id, { ...l, account_id: accountId });
  }
  const loans = Array.from(loanMap.values());
  const validLoanIds = new Set(loans.map((l) => l.id));

  const budgetMap = new Map<string, Omit<TablesInsert<"budgets">, "user_id">>();
  for (const b of rawPayload.budgets) {
    const catIds = (b.category_ids ?? [])
      .map((id) => remapCat(id)!)
      .filter((id) => validCategoryIds.has(id));
    const accIds = (b.account_ids ?? [])
      .map((id) => remapAcc(id)!)
      .filter((id) => validAccountIds.has(id));
    budgetMap.set(b.id, {
      ...b,
      category_ids: Array.from(new Set(catIds)),
      account_ids: Array.from(new Set(accIds)),
    });
  }
  const budgets = Array.from(budgetMap.values());

  // Tier 3: loan_records
  let orphanLoanRecordAccounts = 0;
  const loanRecordMap = new Map<
    string,
    Omit<TablesInsert<"loan_records">, "user_id">
  >();
  for (const lr of rawPayload.loan_records) {
    if (!validLoanIds.has(lr.loan_id)) {
      skippedRows.push({
        table: "loan_records",
        identifier: lr.id,
        reason: "loan_id không tồn tại.",
      });
      continue;
    }
    let accountId = remapAcc(lr.account_id);
    if (accountId && !validAccountIds.has(accountId)) {
      accountId = null;
      orphanLoanRecordAccounts++;
    }
    loanRecordMap.set(lr.id, { ...lr, account_id: accountId });
  }
  const loan_records = Array.from(loanRecordMap.values());
  const validLoanRecordIds = new Set(loan_records.map((lr) => lr.id));

  // Tier 4: transactions -> tags_association
  let orphanTxCategories = 0;
  let orphanTxRules = 0;
  let orphanTxLoans = 0;
  let orphanTxLoanRecords = 0;

  const txMap = new Map<
    string,
    Omit<TablesInsert<"transactions">, "user_id">
  >();
  for (const tx of rawPayload.transactions) {
    const accountId = remapAcc(tx.account_id) ?? "";
    if (!validAccountIds.has(accountId)) {
      skippedRows.push({
        table: "transactions",
        identifier: tx.title ?? tx.id,
        reason: "account_id không tồn tại.",
      });
      continue;
    }

    if (!(Number(tx.amount) > 0)) {
      skippedRows.push({
        table: "transactions",
        identifier: tx.title ?? tx.id,
        reason: "Số tiền giao dịch <= 0.",
      });
      continue;
    }

    let toAccountId = remapAcc(tx.to_account_id);
    if (tx.type === "TRANSFER") {
      if (
        !toAccountId ||
        toAccountId === accountId ||
        !validAccountIds.has(toAccountId)
      ) {
        skippedRows.push({
          table: "transactions",
          identifier: tx.title ?? tx.id,
          reason:
            "Tài khoản đích của giao dịch chuyển khoản không tồn tại hoặc đã bị xóa (khớp quy tắc Android).",
        });
        continue;
      }
    } else {
      toAccountId = null;
    }

    let categoryId = remapCat(tx.category_id);
    if (categoryId && !validCategoryIds.has(categoryId)) {
      categoryId = null;
      orphanTxCategories++;
    }

    let ruleId = tx.recurring_rule_id ?? null;
    if (ruleId && !validRuleIds.has(ruleId)) {
      ruleId = null;
      orphanTxRules++;
    }

    let loanId = tx.loan_id ?? null;
    if (loanId && !validLoanIds.has(loanId)) {
      loanId = null;
      orphanTxLoans++;
    }

    let loanRecordId = tx.loan_record_id ?? null;
    if (loanRecordId && !validLoanRecordIds.has(loanRecordId)) {
      loanRecordId = null;
      orphanTxLoanRecords++;
    }

    txMap.set(tx.id, {
      ...tx,
      account_id: accountId,
      to_account_id: toAccountId,
      category_id: categoryId,
      recurring_rule_id: ruleId,
      loan_id: loanId,
      loan_record_id: loanRecordId,
    });
  }
  const transactions = Array.from(txMap.values());
  const validTxIds = new Set(transactions.map((t) => t.id));

  const tagAssocMap = new Map<
    string,
    Omit<TablesInsert<"tags_association">, "user_id">
  >();
  for (const ta of rawPayload.tags_association) {
    const tagId = remapTag(ta.tag_id);
    if (!validTagIds.has(tagId) || !validTxIds.has(ta.associated_id)) {
      skippedRows.push({
        table: "tags_association",
        identifier: `${ta.tag_id} → ${ta.associated_id}`,
        reason: "Tag hoặc giao dịch liên kết không tồn tại.",
      });
      continue;
    }
    tagAssocMap.set(`${tagId}::${ta.associated_id}`, {
      ...ta,
      tag_id: tagId,
    });
  }
  const tags_association = Array.from(tagAssocMap.values());

  if (orphanTxCategories > 0 || orphanRuleCategories > 0) {
    const total = orphanTxCategories + orphanRuleCategories;
    warnings.push({
      code: "ORPHAN_CATEGORIES_NULLIFIED",
      count: total,
      message: `Đã tự động gỡ liên kết ${total} danh mục đã bị xóa/không tồn tại để đảm bảo toàn vẹn khóa ngoại (FK).`,
    });
  }
  if (orphanLoanAccounts + orphanLoanRecordAccounts > 0) {
    const total = orphanLoanAccounts + orphanLoanRecordAccounts;
    warnings.push({
      code: "ORPHAN_ACCOUNTS_NULLIFIED",
      count: total,
      message: `Đã tự động gỡ ${total} tham chiếu tài khoản phụ không tồn tại.`,
    });
  }
  if (orphanTxRules + orphanTxLoans + orphanTxLoanRecords > 0) {
    const total = orphanTxRules + orphanTxLoans + orphanTxLoanRecords;
    warnings.push({
      code: "ORPHAN_LINKS_NULLIFIED",
      count: total,
      message: `Đã tự động gỡ ${total} liên kết định kỳ/khoản vay không còn tồn tại trong giao dịch.`,
    });
  }
  if (skippedRows.length > 0) {
    warnings.push({
      code: "ROWS_SKIPPED",
      count: skippedRows.length,
      message: `Có ${skippedRows.length} bản ghi bị bỏ qua do thiếu khóa chính/khóa ngoại bắt buộc hoặc số tiền không hợp lệ.`,
    });
  }

  const accNameMap = new Map<string, string>();
  for (const a of existing.accounts) accNameMap.set(a.id, a.name);
  for (const a of accounts) accNameMap.set(a.id, a.name);

  const catNameMap = new Map<string, string>();
  for (const c of existing.categories) catNameMap.set(c.id, c.name);
  for (const c of categories) catNameMap.set(c.id, c.name);

  const sortedSample = [...transactions]
    .sort((a, b) => (b.date_time ?? "").localeCompare(a.date_time ?? ""))
    .slice(0, 10)
    .map((tx) => ({
      dateTime: tx.date_time ?? null,
      type: tx.type,
      amount: Number(tx.amount) || 0,
      title:
        tx.title ||
        (tx.category_id ? catNameMap.get(tx.category_id) : undefined) ||
        tx.type,
      accountName: accNameMap.get(tx.account_id) ?? "?",
      categoryName: tx.category_id
        ? catNameMap.get(tx.category_id) ?? "—"
        : "—",
    }));

  const payload: NormalizedImportPayload = {
    accounts,
    categories,
    tags,
    exchange_rates,
    planned_payment_rules,
    loans,
    loan_records,
    budgets,
    transactions,
    tags_association,
  };

  return {
    fileName,
    detectedFormat,
    counts: {
      accounts: accounts.length,
      categories: categories.length,
      tags: tags.length,
      exchange_rates: exchange_rates.length,
      planned_payment_rules: planned_payment_rules.length,
      loans: loans.length,
      loan_records: loan_records.length,
      budgets: budgets.length,
      transactions: transactions.length,
      tags_association: tags_association.length,
    },
    newEntities,
    warnings,
    skippedRows,
    sampleTransactions: sortedSample,
    payload,
  };
}

const BATCH_SIZE = 300;

function emptyCounts(): CloudTableCounts {
  return {
    accounts: 0,
    categories: 0,
    tags: 0,
    exchange_rates: 0,
    planned_payment_rules: 0,
    loans: 0,
    loan_records: 0,
    budgets: 0,
    transactions: 0,
    tags_association: 0,
  };
}

export async function executeImport(
  preview: ImportPreview,
  mode: ImportMode,
  onProgress: (progress: ImportProgress) => void,
  targetOverride?: "cloud" | "local"
): Promise<ImportExecutionResult> {
  const target =
    targetOverride ?? ((await isCloudSessionActive()) ? "cloud" : "local");
  const nowIso = new Date().toISOString();
  const importedCounts = emptyCounts();
  const { payload } = preview;

  if (target === "local") {
    if (mode === "replace") {
      onProgress({
        percent: 5,
        stage: "Đang xóa mềm dữ liệu cục bộ cũ...",
      });
      await localSoftDeleteAll(nowIso);
    }

    const stampLocal = <T extends Record<string, unknown>>(row: T) => ({
      ...row,
      user_id: LOCAL_USER_ID,
      created_at:
        typeof row.created_at === "string" && row.created_at
          ? row.created_at
          : nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });

    const steps: {
      key: keyof CloudTableCounts;
      label: string;
      run: () => Promise<number>;
    }[] = [
      {
        key: "accounts",
        label: "Tài khoản",
        run: async () => {
          const rows = payload.accounts.map(stampLocal) as Tables<"accounts">[];
          await localPutMany("accounts", rows);
          return rows.length;
        },
      },
      {
        key: "categories",
        label: "Danh mục",
        run: async () => {
          const rows = payload.categories.map(stampLocal) as Tables<"categories">[];
          await localPutMany("categories", rows);
          return rows.length;
        },
      },
      {
        key: "tags",
        label: "Thẻ (Tags)",
        run: async () => {
          const rows = payload.tags.map(stampLocal) as Tables<"tags">[];
          await localPutMany("tags", rows);
          return rows.length;
        },
      },
      {
        key: "exchange_rates",
        label: "Tỷ giá",
        run: async () => {
          const rows = payload.exchange_rates.map(
            stampLocal
          ) as Tables<"exchange_rates">[];
          await localPutMany("exchange_rates", rows);
          return rows.length;
        },
      },
      {
        key: "planned_payment_rules",
        label: "Định kỳ",
        run: async () => {
          const rows = payload.planned_payment_rules.map(
            stampLocal
          ) as Tables<"planned_payment_rules">[];
          await localPutMany("planned_payment_rules", rows);
          return rows.length;
        },
      },
      {
        key: "loans",
        label: "Khoản vay",
        run: async () => {
          const rows = payload.loans.map(stampLocal) as Tables<"loans">[];
          await localPutMany("loans", rows);
          return rows.length;
        },
      },
      {
        key: "budgets",
        label: "Ngân sách",
        run: async () => {
          const rows = payload.budgets.map(stampLocal) as Tables<"budgets">[];
          await localPutMany("budgets", rows);
          return rows.length;
        },
      },
      {
        key: "loan_records",
        label: "Lịch sử vay",
        run: async () => {
          const rows = payload.loan_records.map(
            stampLocal
          ) as Tables<"loan_records">[];
          await localPutMany("loan_records", rows);
          return rows.length;
        },
      },
      {
        key: "transactions",
        label: "Giao dịch",
        run: async () => {
          const rows = payload.transactions.map(
            stampLocal
          ) as Tables<"transactions">[];
          await localPutMany("transactions", rows);
          return rows.length;
        },
      },
      {
        key: "tags_association",
        label: "Liên kết Tag",
        run: async () => {
          const rows = payload.tags_association.map(
            stampLocal
          ) as Tables<"tags_association">[];
          await localPutMany("tags_association", rows);
          return rows.length;
        },
      },
    ];

    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      onProgress({
        percent: Math.round(10 + ((i + 1) / steps.length) * 88),
        stage: `Đang lưu ${s.label} vào dữ liệu Offline...`,
      });
      importedCounts[s.key] = await s.run();
    }

    onProgress({ percent: 100, stage: "Hoàn tất nhập dữ liệu Offline!" });
    return {
      ok: true,
      importedCounts,
      skippedCount: preview.skippedRows.length,
      errors: [],
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      importedCounts,
      skippedCount: preview.skippedRows.length,
      errors: ["Phiên đăng nhập Cloud đã hết hạn. Vui lòng đăng nhập lại."],
    };
  }

  const errors: string[] = [];

  if (mode === "replace") {
    onProgress({
      percent: 5,
      stage: "Đang xóa mềm dữ liệu cũ trên Cloud...",
    });
    const delRes = await softDeleteAllUserData();
    if (!delRes.ok) {
      return {
        ok: false,
        importedCounts,
        skippedCount: preview.skippedRows.length,
        errors: [delRes.error ?? "Không thể xóa mềm dữ liệu cũ."],
      };
    }
  }

  const stampRow = <T extends Record<string, unknown>>(row: T) => ({
    ...row,
    user_id: user.id,
    created_at:
      typeof row.created_at === "string" && row.created_at
        ? row.created_at
        : nowIso,
    updated_at: nowIso,
    deleted_at: null,
  });

  const totalRows = Math.max(
    1,
    Object.values(preview.counts).reduce((s, n) => s + n, 0)
  );
  let processedRows = 0;

  async function upsertBatches<T extends Record<string, unknown>>(
    tableKey: keyof CloudTableCounts,
    label: string,
    rows: T[],
    runUpsert: (
      batch: (T & {
        user_id: string;
        created_at: string;
        updated_at: string;
        deleted_at: null;
      })[]
    ) => PromiseLike<{ error: { message: string } | null }>
  ) {
    if (rows.length === 0) return;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const slice = rows.slice(i, i + BATCH_SIZE).map(stampRow);
      const pct = Math.min(
        98,
        Math.round(10 + (processedRows / totalRows) * 88)
      );
      onProgress({
        percent: pct,
        stage: `Đang nhập ${label} (${Math.min(
          i + slice.length,
          rows.length
        )}/${rows.length})...`,
      });

      const { error } = await runUpsert(slice);
      if (error) {
        errors.push(`${tableKey} (batch ${i + 1}): ${error.message}`);
      } else {
        importedCounts[tableKey] += slice.length;
      }
      processedRows += slice.length;
    }
  }

  // Tier 1: independent tables
  await upsertBatches("accounts", "Tài khoản", payload.accounts, (b) =>
    supabase.from("accounts").upsert(b, { onConflict: "id" })
  );
  await upsertBatches("categories", "Danh mục", payload.categories, (b) =>
    supabase.from("categories").upsert(b, { onConflict: "id" })
  );
  await upsertBatches("tags", "Thẻ (Tags)", payload.tags, (b) =>
    supabase.from("tags").upsert(b, { onConflict: "id" })
  );
  await upsertBatches("exchange_rates", "Tỷ giá", payload.exchange_rates, (b) =>
    supabase
      .from("exchange_rates")
      .upsert(b, { onConflict: "user_id,base_currency,currency" })
  );

  // Tier 2: dependent on tier 1
  await upsertBatches(
    "planned_payment_rules",
    "Định kỳ",
    payload.planned_payment_rules,
    (b) => supabase.from("planned_payment_rules").upsert(b, { onConflict: "id" })
  );
  await upsertBatches("loans", "Khoản vay", payload.loans, (b) =>
    supabase.from("loans").upsert(b, { onConflict: "id" })
  );
  await upsertBatches("budgets", "Ngân sách", payload.budgets, (b) =>
    supabase.from("budgets").upsert(b, { onConflict: "id" })
  );

  // Tier 3: dependent on tier 2
  await upsertBatches("loan_records", "Lịch sử vay", payload.loan_records, (b) =>
    supabase.from("loan_records").upsert(b, { onConflict: "id" })
  );

  // Tier 4: dependent on tier 1-3
  await upsertBatches("transactions", "Giao dịch", payload.transactions, (b) =>
    supabase.from("transactions").upsert(b, { onConflict: "id" })
  );
  await upsertBatches(
    "tags_association",
    "Liên kết Tag",
    payload.tags_association,
    (b) =>
      supabase
        .from("tags_association")
        .upsert(b, { onConflict: "user_id,tag_id,associated_id" })
  );

  onProgress({ percent: 100, stage: "Hoàn tất nhập dữ liệu!" });

  return {
    ok: errors.length === 0,
    importedCounts,
    skippedCount: preview.skippedRows.length,
    errors,
  };
}

export async function pushLocalDataToCloud(
  onProgress: (progress: ImportProgress) => void
): Promise<ImportExecutionResult> {
  if (!(await isCloudSessionActive())) {
    return {
      ok: false,
      importedCounts: emptyCounts(),
      skippedCount: 0,
      errors: ["Bạn chưa đăng nhập tài khoản Supabase Cloud."],
    };
  }

  onProgress({ percent: 5, stage: "Đang đọc dữ liệu Offline cục bộ..." });
  const localBundle = await localGetFullBackupBundle();
  const preview = parseAndPrepareImport(
    "local-offline-data.json",
    JSON.stringify(localBundle),
    { accounts: [], categories: [], tags: [] },
    { mode: "merge", mergeByName: false, defaultCurrency: "VND" }
  );

  return executeImport(preview, "merge", onProgress, "cloud");
}

export async function cacheCloudDataToLocal(
  onProgress?: (progress: ImportProgress) => void
): Promise<{ ok: boolean; count: number; error?: string }> {
  if (!(await isCloudSessionActive())) {
    return {
      ok: false,
      count: 0,
      error: "Bạn chưa đăng nhập tài khoản Supabase Cloud.",
    };
  }

  try {
    onProgress?.({ percent: 15, stage: "Đang tải toàn bộ 10 bảng từ Cloud..." });
    const cloudBundle = await fetchFullBackupData(supabase, "cloud");
    const nowIso = new Date().toISOString();

    onProgress?.({ percent: 45, stage: "Đang làm mới bộ nhớ đệm Offline..." });
    await localSoftDeleteAll(nowIso);

    const stamp = <T extends Record<string, unknown>>(rows: T[]): T[] =>
      rows.map((r) => ({ ...r, user_id: LOCAL_USER_ID }));

    await Promise.all([
      localPutMany("accounts", stamp(cloudBundle.accounts)),
      localPutMany("categories", stamp(cloudBundle.categories)),
      localPutMany("tags", stamp(cloudBundle.tags)),
      localPutMany("exchange_rates", stamp(cloudBundle.exchange_rates)),
      localPutMany(
        "planned_payment_rules",
        stamp(cloudBundle.planned_payment_rules)
      ),
      localPutMany("loans", stamp(cloudBundle.loans)),
      localPutMany("budgets", stamp(cloudBundle.budgets)),
      localPutMany("loan_records", stamp(cloudBundle.loan_records)),
      localPutMany("transactions", stamp(cloudBundle.transactions)),
      localPutMany("tags_association", stamp(cloudBundle.tags_association)),
    ]);

    const total =
      cloudBundle.accounts.length +
      cloudBundle.categories.length +
      cloudBundle.tags.length +
      cloudBundle.exchange_rates.length +
      cloudBundle.planned_payment_rules.length +
      cloudBundle.loans.length +
      cloudBundle.budgets.length +
      cloudBundle.loan_records.length +
      cloudBundle.transactions.length +
      cloudBundle.tags_association.length;

    onProgress?.({
      percent: 100,
      stage: "Đã lưu bản sao Cloud về Offline thành công!",
    });

    return { ok: true, count: total };
  } catch (err) {
    return {
      ok: false,
      count: 0,
      error:
        err instanceof Error
          ? err.message
          : "Không thể tải bản sao Cloud về Offline.",
    };
  }
}
