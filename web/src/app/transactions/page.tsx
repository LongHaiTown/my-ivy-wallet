import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fetchAllActiveTransactions } from "@/lib/queries";
import { AppHeader } from "@/components/AppHeader";
import { TransactionsClient } from "@/components/TransactionsClient";

export default async function TransactionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [accountsRes, categoriesRes, tagsRes, tagAssocRes, transactions] =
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

  const txTagsMap: Record<string, string[]> = {};
  for (const row of tagAssocRes.data ?? []) {
    if (!txTagsMap[row.associated_id]) txTagsMap[row.associated_id] = [];
    txTagsMap[row.associated_id].push(row.tag_id);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <AppHeader
        userEmail={user.email ?? ""}
        subtitle={`${transactions.length.toLocaleString("vi-VN")} giao dịch đang hoạt động`}
      />
      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
        <TransactionsClient
          transactions={transactions}
          accounts={accountsRes.data ?? []}
          categories={categoriesRes.data ?? []}
          tags={tagsRes.data ?? []}
          txTagsMap={txTagsMap}
        />
      </main>
    </div>
  );
}
