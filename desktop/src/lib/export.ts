import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { supabase } from "@/lib/supabase";
import { fetchFullBackupData } from "@/lib/queries";
import type { DesktopSettings } from "@/lib/settings";
import {
  createSingleFileZipBytes,
  encodeUtf16BeWithBom,
} from "@/lib/zipFallback";

export type CsvExportProfile = "desktop" | "android";

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function toEpochMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function toLocalIsoDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function triggerBrowserDownload(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

async function saveWithDialog(
  defaultFileName: string,
  filterName: string,
  extension: string,
  content: string,
  utf8Bom: boolean
): Promise<{ saved: boolean; path?: string }> {
  if (isTauriRuntime()) {
    const filePath = await save({
      defaultPath: defaultFileName,
      filters: [{ name: filterName, extensions: [extension] }],
    });
    if (!filePath) return { saved: false };
    await invoke("save_text_file", {
      path: filePath,
      content,
      utf8Bom,
    });
    return { saved: true, path: filePath };
  }

  const blob = new Blob([utf8Bom ? "\uFEFF" + content : content], {
    type:
      extension === "csv"
        ? "text/csv;charset=utf-8"
        : "application/json;charset=utf-8",
  });
  triggerBrowserDownload(defaultFileName, blob);
  return { saved: true, path: defaultFileName };
}

export async function exportTransactionsCsv(
  profile: CsvExportProfile = "desktop"
): Promise<{
  saved: boolean;
  path?: string;
}> {
  const stamp = new Date().toISOString().slice(0, 10);
  const bundle = await fetchFullBackupData(supabase);
  const accMap = new Map(bundle.accounts.map((a) => [a.id, a]));
  const catMap = new Map(bundle.categories.map((c) => [c.id, c.name]));

  if (profile === "android") {
    // Matches shared/domain/.../IvyCsvRow.kt (15 columns)
    const header = [
      "Date",
      "Title",
      "Category",
      "Account",
      "Amount",
      "Currency",
      "Type",
      "Transfer Amount",
      "Transfer Currency",
      "To Account",
      "Receive Amount",
      "Receive Currency",
      "Description",
      "Due Date",
      "ID",
    ];

    const lines = [header.join(",")];
    for (const tx of bundle.transactions) {
      const acc = accMap.get(tx.account_id);
      const toAcc = tx.to_account_id ? accMap.get(tx.to_account_id) : undefined;
      const accCurrency = acc?.currency ?? "VND";
      const toCurrency = toAcc?.currency ?? accCurrency;
      const isTransfer = tx.type === "TRANSFER";

      const row = [
        csvEscape(toLocalIsoDateTime(tx.date_time)),
        csvEscape(tx.title ?? ""),
        csvEscape(tx.category_id ? catMap.get(tx.category_id) ?? "" : ""),
        csvEscape(acc?.name ?? ""),
        csvEscape(isTransfer ? "0" : tx.amount),
        csvEscape(accCurrency),
        csvEscape(tx.type),
        csvEscape(isTransfer ? tx.amount : ""),
        csvEscape(isTransfer ? accCurrency : ""),
        csvEscape(isTransfer ? toAcc?.name ?? "" : ""),
        csvEscape(isTransfer ? tx.to_amount ?? tx.amount : ""),
        csvEscape(isTransfer ? toCurrency : ""),
        csvEscape(tx.description ?? ""),
        csvEscape(toLocalIsoDateTime(tx.due_date)),
        csvEscape(tx.id),
      ];
      lines.push(row.join(","));
    }

    return saveWithDialog(
      `IvyWalletExport_${stamp}.csv`,
      "Ivy Android CSV",
      "csv",
      lines.join("\r\n"),
      true
    );
  }

  const tagMap = new Map(bundle.tags.map((t) => [t.id, t.name]));
  const txTags = new Map<string, string[]>();
  for (const row of bundle.tags_association) {
    const name = tagMap.get(row.tag_id);
    if (!name) continue;
    const list = txTags.get(row.associated_id) ?? [];
    list.push(name);
    txTags.set(row.associated_id, list);
  }

  const header = [
    "DateTime",
    "Type",
    "Amount",
    "Currency",
    "Account",
    "ToAccount",
    "ToAmount",
    "Category",
    "Title",
    "Description",
    "Tags",
  ];

  const lines = [header.join(",")];
  for (const tx of bundle.transactions) {
    const acc = accMap.get(tx.account_id);
    const toAcc = tx.to_account_id ? accMap.get(tx.to_account_id) : undefined;
    const row = [
      csvEscape(tx.date_time ?? ""),
      csvEscape(tx.type),
      csvEscape(tx.amount),
      csvEscape(acc?.currency ?? "VND"),
      csvEscape(acc?.name ?? ""),
      csvEscape(toAcc?.name ?? ""),
      csvEscape(tx.to_amount ?? ""),
      csvEscape(tx.category_id ? catMap.get(tx.category_id) ?? "" : ""),
      csvEscape(tx.title ?? ""),
      csvEscape(tx.description ?? ""),
      csvEscape((txTags.get(tx.id) ?? []).join("; ")),
    ];
    lines.push(row.join(","));
  }

  return saveWithDialog(
    `my-ivy-wallet-transactions-${stamp}.csv`,
    "CSV Spreadsheet",
    "csv",
    lines.join("\r\n"),
    true
  );
}

export async function exportBackupJson(): Promise<{
  saved: boolean;
  path?: string;
}> {
  const stamp = new Date().toISOString().slice(0, 10);
  const bundle = await fetchFullBackupData(supabase);

  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    source: "my-ivy-wallet-desktop-tauri",
    ...bundle,
  };

  return saveWithDialog(
    `my-ivy-wallet-backup-${stamp}.json`,
    "JSON Backup",
    "json",
    JSON.stringify(payload, null, 2),
    false
  );
}

export async function exportAndroidBackupZip(
  settings: DesktopSettings
): Promise<{ saved: boolean; path?: string }> {
  const stamp = new Date().toISOString().slice(0, 10);
  const bundle = await fetchFullBackupData(supabase);

  const androidTheme =
    settings.theme === "light"
      ? "LIGHT"
      : settings.theme === "dark"
        ? "DARK"
        : "AUTO";

  const completeData = {
    accounts: bundle.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      color: a.color,
      icon: a.icon,
      orderNum: a.order_num,
      includeInBalance: a.include_in_balance,
      isSynced: true,
      isDeleted: false,
    })),
    budgets: bundle.budgets.map((b) => ({
      id: b.id,
      name: b.name,
      amount: Number(b.amount) || 0,
      categoryIdsSerialized: (b.category_ids ?? []).join(","),
      accountIdsSerialized: (b.account_ids ?? []).join(","),
      orderId: b.order_id,
      isSynced: true,
      isDeleted: false,
    })),
    categories: bundle.categories.map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      icon: c.icon,
      orderNum: c.order_num,
      isSynced: true,
      isDeleted: false,
    })),
    loanRecords: bundle.loan_records.map((r) => ({
      id: r.id,
      loanId: r.loan_id,
      amount: Number(r.amount) || 0,
      note: r.note,
      dateTime: toEpochMs(r.date_time) ?? Date.now(),
      interest: r.interest,
      accountId: r.account_id,
      convertedAmount:
        r.converted_amount !== null ? Number(r.converted_amount) : null,
      loanRecordType: r.loan_record_type,
      isSynced: true,
      isDeleted: false,
    })),
    loans: bundle.loans.map((l) => ({
      id: l.id,
      name: l.name,
      amount: Number(l.amount) || 0,
      type: l.type,
      color: l.color,
      icon: l.icon,
      orderNum: l.order_num,
      accountId: l.account_id,
      note: l.note,
      dateTime: toEpochMs(l.date_time),
      isSynced: true,
      isDeleted: false,
    })),
    plannedPaymentRules: bundle.planned_payment_rules.map((p) => ({
      id: p.id,
      startDate: toEpochMs(p.start_date),
      intervalN: p.interval_n,
      intervalType: p.interval_type,
      oneTime: p.one_time,
      type: p.type,
      accountId: p.account_id,
      amount: Number(p.amount) || 0,
      categoryId: p.category_id,
      title: p.title,
      description: p.description,
      isSynced: true,
      isDeleted: false,
    })),
    settings: [
      {
        id: crypto.randomUUID(),
        theme: androidTheme,
        currency: settings.defaultCurrency || "VND",
        bufferAmount: 0,
        name: settings.displayName.trim() || "My Ivy Wallet",
        isSynced: true,
        isDeleted: false,
      },
    ],
    transactions: bundle.transactions.map((t) => ({
      id: t.id,
      accountId: t.account_id,
      type: t.type,
      amount: Number(t.amount) || 0,
      toAccountId: t.to_account_id,
      toAmount: t.to_amount !== null ? Number(t.to_amount) : null,
      title: t.title,
      description: t.description,
      dateTime: toEpochMs(t.date_time),
      categoryId: t.category_id,
      dueDate: toEpochMs(t.due_date),
      recurringRuleId: t.recurring_rule_id,
      paidForDateTime: toEpochMs(t.paid_for_date_time),
      attachmentUrl: t.attachment_url,
      loanId: t.loan_id,
      loanRecordId: t.loan_record_id,
      isSynced: true,
      isDeleted: false,
    })),
    sharedPrefs: {
      show_notifications: "true",
      app_lock_enabled: "false",
      hide_current_balance: String(settings.hideBalance),
      transfers_as_income_expense: String(
        settings.treatTransfersAsIncomeExpense
      ),
    },
    tags: bundle.tags.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      color: t.color,
      icon: t.icon,
      orderNum: t.order_num,
      creationTime: toEpochMs(t.creation_time) ?? Date.now(),
      isDeleted: false,
      lastSyncTime: 0,
    })),
    tagAssociations: bundle.tags_association.map((a) => ({
      tagId: a.tag_id,
      associatedId: a.associated_id,
      lastSyncTime: 0,
      isDeleted: false,
    })),
  };

  const jsonContent = JSON.stringify(completeData);
  const defaultFileName = `IvyWalletBackup_${stamp}.zip`;

  if (isTauriRuntime()) {
    const filePath = await save({
      defaultPath: defaultFileName,
      filters: [{ name: "Ivy Wallet Android Backup", extensions: ["zip"] }],
    });
    if (!filePath) return { saved: false };
    await invoke("save_android_backup_zip", {
      path: filePath,
      jsonContent,
    });
    return { saved: true, path: filePath };
  }

  const utf16Bytes = encodeUtf16BeWithBom(jsonContent);
  const zipBytes = createSingleFileZipBytes("data.json", utf16Bytes);
  triggerBrowserDownload(
    defaultFileName,
    new Blob([zipBytes], { type: "application/zip" })
  );
  return { saved: true, path: defaultFileName };
}
