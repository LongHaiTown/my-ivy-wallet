import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchAllActiveTransactions } from "@/lib/queries";

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") || "csv").toLowerCase();
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    const [
      accounts,
      categories,
      budgets,
      plannedPaymentRules,
      loans,
      loanRecords,
      tags,
      tagsAssociation,
      exchangeRates,
      transactions,
    ] = await Promise.all([
      supabase.from("accounts").select("*").is("deleted_at", null),
      supabase.from("categories").select("*").is("deleted_at", null),
      supabase.from("budgets").select("*").is("deleted_at", null),
      supabase.from("planned_payment_rules").select("*").is("deleted_at", null),
      supabase.from("loans").select("*").is("deleted_at", null),
      supabase.from("loan_records").select("*").is("deleted_at", null),
      supabase.from("tags").select("*").is("deleted_at", null),
      supabase.from("tags_association").select("*").is("deleted_at", null),
      supabase.from("exchange_rates").select("*").is("deleted_at", null),
      fetchAllActiveTransactions(supabase),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      source: "my-ivy-wallet-web",
      accounts: accounts.data ?? [],
      categories: categories.data ?? [],
      budgets: budgets.data ?? [],
      planned_payment_rules: plannedPaymentRules.data ?? [],
      loans: loans.data ?? [],
      loan_records: loanRecords.data ?? [],
      tags: tags.data ?? [],
      tags_association: tagsAssociation.data ?? [],
      exchange_rates: exchangeRates.data ?? [],
      transactions,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="my-ivy-wallet-backup-${stamp}.json"`,
      },
    });
  }

  // Default: CSV export of all active transactions (UTF-8 BOM for Excel Vietnamese support)
  const [accountsRes, categoriesRes, tagsRes, tagAssocRes, transactions] =
    await Promise.all([
      supabase.from("accounts").select("id, name, currency").is("deleted_at", null),
      supabase.from("categories").select("id, name").is("deleted_at", null),
      supabase.from("tags").select("id, name").is("deleted_at", null),
      supabase.from("tags_association").select("tag_id, associated_id").is("deleted_at", null),
      fetchAllActiveTransactions(supabase),
    ]);

  const accMap = new Map((accountsRes.data ?? []).map((a) => [a.id, a]));
  const catMap = new Map((categoriesRes.data ?? []).map((c) => [c.id, c.name]));
  const tagMap = new Map((tagsRes.data ?? []).map((t) => [t.id, t.name]));
  const txTags = new Map<string, string[]>();
  for (const row of tagAssocRes.data ?? []) {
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
  for (const tx of transactions) {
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

  const bom = "\uFEFF";
  return new NextResponse(bom + lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-ivy-wallet-transactions-${stamp}.csv"`,
    },
  });
}
