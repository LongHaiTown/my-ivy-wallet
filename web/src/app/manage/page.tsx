import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fetchAllActiveTransactions } from "@/lib/queries";
import {
  computeAccountBalances,
  computeBudgetsProgress,
  getMonthKey,
} from "@/lib/finance";
import { AppHeader } from "@/components/AppHeader";
import { ManageClient } from "@/components/ManageClient";

export default async function ManagePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [accountsRes, categoriesRes, budgetsRes, transactions] = await Promise.all([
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
    fetchAllActiveTransactions(supabase),
  ]);

  const accounts = accountsRes.data ?? [];
  const categories = categoriesRes.data ?? [];
  const budgets = budgetsRes.data ?? [];

  const accountsWithBalance = computeAccountBalances(accounts, transactions);

  const categoryUsage: Record<string, number> = {};
  for (const tx of transactions) {
    if (tx.category_id) {
      categoryUsage[tx.category_id] = (categoryUsage[tx.category_id] ?? 0) + 1;
    }
  }

  const now = new Date();
  const currentMonthKey = getMonthKey(now);
  const latestDatedTx = transactions.find((t) => t.date_time !== null);
  const referenceDate =
    transactions.some(
      (t) => t.date_time && getMonthKey(new Date(t.date_time)) === currentMonthKey
    ) || !latestDatedTx?.date_time
      ? now
      : new Date(latestDatedTx.date_time);

  const activeMonthKey = getMonthKey(referenceDate);
  const activeMonthLabel = `Tháng ${referenceDate.getMonth() + 1}/${referenceDate.getFullYear()}`;
  const budgetsProgress = computeBudgetsProgress(
    budgets,
    transactions,
    activeMonthKey
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <AppHeader
        userEmail={user.email ?? ""}
        subtitle="Tài khoản, Danh mục, Ngân sách & Sao lưu"
      />
      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
        <ManageClient
          accounts={accountsWithBalance}
          categories={categories}
          categoryUsage={categoryUsage}
          budgetsProgress={budgetsProgress}
          activeMonthLabel={activeMonthLabel}
        />
      </main>
    </div>
  );
}
