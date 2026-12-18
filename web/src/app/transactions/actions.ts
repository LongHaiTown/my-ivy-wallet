"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type TxType = "INCOME" | "EXPENSE" | "TRANSFER";

export interface TransactionInput {
  type: TxType;
  amount: number;
  accountId: string;
  toAccountId?: string | null;
  toAmount?: number | null;
  categoryId?: string | null;
  title?: string | null;
  description?: string | null;
  dateTimeIso: string;
  tagIds: string[];
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function validateInput(input: TransactionInput): string | null {
  if (!["INCOME", "EXPENSE", "TRANSFER"].includes(input.type)) {
    return "Loại giao dịch không hợp lệ.";
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return "Số tiền phải lớn hơn 0.";
  }
  if (!input.accountId) {
    return "Vui lòng chọn tài khoản.";
  }
  if (input.type === "TRANSFER") {
    if (!input.toAccountId) {
      return "Vui lòng chọn tài khoản đích cho giao dịch chuyển khoản.";
    }
    if (input.toAccountId === input.accountId) {
      return "Tài khoản nguồn và tài khoản đích không được trùng nhau.";
    }
  }
  if (!input.dateTimeIso || Number.isNaN(Date.parse(input.dateTimeIso))) {
    return "Thời gian giao dịch không hợp lệ.";
  }
  return null;
}

export async function createTransactionAction(
  input: TransactionInput
): Promise<ActionResult> {
  const validationError = validateInput(input);
  if (validationError) return { ok: false, error: validationError };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();
  const txId = crypto.randomUUID();

  const { error: txError } = await supabase.from("transactions").insert({
    id: txId,
    user_id: user.id,
    account_id: input.accountId,
    type: input.type,
    amount: input.amount,
    to_account_id: input.type === "TRANSFER" ? input.toAccountId ?? null : null,
    to_amount:
      input.type === "TRANSFER"
        ? input.toAmount && input.toAmount > 0
          ? input.toAmount
          : input.amount
        : null,
    category_id: input.type === "TRANSFER" ? null : input.categoryId || null,
    title: input.title?.trim() || null,
    description: input.description?.trim() || null,
    date_time: new Date(input.dateTimeIso).toISOString(),
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  });

  if (txError) {
    return { ok: false, error: `Lỗi tạo giao dịch: ${txError.message}` };
  }

  if (input.tagIds.length > 0) {
    const tagRows = input.tagIds.map((tagId) => ({
      user_id: user.id,
      tag_id: tagId,
      associated_id: txId,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    }));
    const { error: tagError } = await supabase
      .from("tags_association")
      .upsert(tagRows, { onConflict: "user_id,tag_id,associated_id" });
    if (tagError) {
      return { ok: false, error: `Đã tạo giao dịch nhưng lỗi gắn tag: ${tagError.message}` };
    }
  }

  revalidatePath("/");
  revalidatePath("/transactions");
  return { ok: true };
}

export async function updateTransactionAction(
  id: string,
  input: TransactionInput
): Promise<ActionResult> {
  const validationError = validateInput(input);
  if (validationError) return { ok: false, error: validationError };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();

  const { error: txError } = await supabase
    .from("transactions")
    .update({
      account_id: input.accountId,
      type: input.type,
      amount: input.amount,
      to_account_id: input.type === "TRANSFER" ? input.toAccountId ?? null : null,
      to_amount:
        input.type === "TRANSFER"
          ? input.toAmount && input.toAmount > 0
            ? input.toAmount
            : input.amount
          : null,
      category_id: input.type === "TRANSFER" ? null : input.categoryId || null,
      title: input.title?.trim() || null,
      description: input.description?.trim() || null,
      date_time: new Date(input.dateTimeIso).toISOString(),
      updated_at: nowIso,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (txError) {
    return { ok: false, error: `Lỗi cập nhật giao dịch: ${txError.message}` };
  }

  // Sync tag associations using soft-delete for removed tags & upsert for selected tags
  const { data: existingTags } = await supabase
    .from("tags_association")
    .select("tag_id")
    .eq("associated_id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  const existingSet = new Set((existingTags ?? []).map((t) => t.tag_id));
  const nextSet = new Set(input.tagIds);

  const toSoftDelete = Array.from(existingSet).filter((tid) => !nextSet.has(tid));
  if (toSoftDelete.length > 0) {
    await supabase
      .from("tags_association")
      .update({ deleted_at: nowIso, updated_at: nowIso })
      .eq("associated_id", id)
      .eq("user_id", user.id)
      .in("tag_id", toSoftDelete);
  }

  if (input.tagIds.length > 0) {
    const tagRows = input.tagIds.map((tagId) => ({
      user_id: user.id,
      tag_id: tagId,
      associated_id: id,
      updated_at: nowIso,
      deleted_at: null,
    }));
    await supabase
      .from("tags_association")
      .upsert(tagRows, { onConflict: "user_id,tag_id,associated_id" });
  }

  revalidatePath("/");
  revalidatePath("/transactions");
  return { ok: true };
}

export async function softDeleteTransactionAction(
  id: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };

  const nowIso = new Date().toISOString();

  // Soft delete only (preserves sync tombstone for Android M5)
  const { error: txError } = await supabase
    .from("transactions")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("user_id", user.id);

  if (txError) {
    return { ok: false, error: `Lỗi xóa giao dịch: ${txError.message}` };
  }

  await supabase
    .from("tags_association")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("associated_id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  revalidatePath("/");
  revalidatePath("/transactions");
  return { ok: true };
}
