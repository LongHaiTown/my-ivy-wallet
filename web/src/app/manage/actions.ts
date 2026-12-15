"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { hexToArgbInt } from "@/lib/format";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/manage");
}

// --- ACCOUNTS ---
export async function saveAccountAction(input: {
  id?: string;
  name: string;
  currency: string;
  colorHex: string;
  includeInBalance: boolean;
  orderNum?: number;
}): Promise<ActionResult> {
  if (!input.name.trim()) return { ok: false, error: "Tên tài khoản không được để trống." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();
  const colorInt = hexToArgbInt(input.colorHex);

  if (input.id) {
    const { error } = await supabase
      .from("accounts")
      .update({
        name: input.name.trim(),
        currency: input.currency.trim().toUpperCase() || "VND",
        color: colorInt,
        include_in_balance: input.includeInBalance,
        updated_at: nowIso,
      })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("accounts").insert({
      id: crypto.randomUUID(),
      user_id: user.id,
      name: input.name.trim(),
      currency: input.currency.trim().toUpperCase() || "VND",
      color: colorInt,
      include_in_balance: input.includeInBalance,
      order_num: input.orderNum ?? 99,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true };
}

export async function softDeleteAccountAction(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("accounts")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };
  revalidateAll();
  return { ok: true };
}

// --- CATEGORIES ---
export async function saveCategoryAction(input: {
  id?: string;
  name: string;
  colorHex: string;
  orderNum?: number;
}): Promise<ActionResult> {
  if (!input.name.trim()) return { ok: false, error: "Tên danh mục không được để trống." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();
  const colorInt = hexToArgbInt(input.colorHex);

  if (input.id) {
    const { error } = await supabase
      .from("categories")
      .update({
        name: input.name.trim(),
        color: colorInt,
        updated_at: nowIso,
      })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("categories").insert({
      id: crypto.randomUUID(),
      user_id: user.id,
      name: input.name.trim(),
      color: colorInt,
      order_num: input.orderNum ?? 99,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true };
}

export async function softDeleteCategoryAction(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("categories")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };
  revalidateAll();
  return { ok: true };
}

// --- BUDGETS ---
export async function saveBudgetAction(input: {
  id?: string;
  name: string;
  amount: number;
  categoryIds: string[];
  accountIds: string[];
  orderId?: number;
}): Promise<ActionResult> {
  if (!input.name.trim()) return { ok: false, error: "Tên ngân sách không được để trống." };
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { ok: false, error: "Hạn mức ngân sách phải lớn hơn 0." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();

  if (input.id) {
    const { error } = await supabase
      .from("budgets")
      .update({
        name: input.name.trim(),
        amount: input.amount,
        category_ids: input.categoryIds,
        account_ids: input.accountIds,
        updated_at: nowIso,
      })
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("budgets").insert({
      id: crypto.randomUUID(),
      user_id: user.id,
      name: input.name.trim(),
      amount: input.amount,
      category_ids: input.categoryIds,
      account_ids: input.accountIds,
      order_id: input.orderId ?? 99,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true };
}

export async function softDeleteBudgetAction(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("budgets")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };
  revalidateAll();
  return { ok: true };
}
