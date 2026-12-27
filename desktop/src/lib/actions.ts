import { isCloudSessionActive, supabase } from "@/lib/supabase";
import { hexToArgbInt } from "@/lib/format";
import {
  LOCAL_USER_ID,
  localGetAllActive,
  localGetById,
  localPutMany,
  localPutOne,
  localSoftDeleteAll,
  localSoftDeleteById,
  localSoftDeleteTxTags,
} from "@/lib/localDb";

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
  sessionExpired?: boolean;
}

function validateTxInput(input: TransactionInput): string | null {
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

async function getCurrentUser() {
  if (!(await isCloudSessionActive())) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function createTransaction(
  input: TransactionInput,
  explicitMode?: "cloud" | "local"
): Promise<ActionResult> {
  const validationError = validateTxInput(input);
  if (validationError) return { ok: false, error: validationError };

  const nowIso = new Date().toISOString();
  const txId = crypto.randomUUID();
  const normalizedToAccount =
    input.type === "TRANSFER" ? input.toAccountId ?? null : null;
  const normalizedToAmount =
    input.type === "TRANSFER"
      ? input.toAmount && input.toAmount > 0
        ? input.toAmount
        : input.amount
      : null;
  const normalizedCategoryId =
    input.type === "TRANSFER" ? null : input.categoryId || null;
  const normalizedDateIso = new Date(input.dateTimeIso).toISOString();

  let cloudUserId: string | null = null;
  if (explicitMode === "cloud") {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.user) {
      return {
        ok: false,
        sessionExpired: true,
        error: "Cloud session expired. Please sign in again in the main window.",
      };
    }
    cloudUserId = session.user.id;
  } else if (explicitMode !== "local") {
    const user = await getCurrentUser();
    cloudUserId = user?.id ?? null;
  }

  if (!cloudUserId) {
    await localPutOne("transactions", {
      id: txId,
      user_id: LOCAL_USER_ID,
      account_id: input.accountId,
      type: input.type,
      amount: input.amount,
      to_account_id: normalizedToAccount,
      to_amount: normalizedToAmount,
      title: input.title?.trim() || null,
      description: input.description?.trim() || null,
      date_time: normalizedDateIso,
      category_id: normalizedCategoryId,
      due_date: null,
      recurring_rule_id: null,
      paid_for_date_time: null,
      attachment_url: null,
      loan_id: null,
      loan_record_id: null,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });

    if (input.tagIds.length > 0) {
      await localPutMany(
        "tags_association",
        input.tagIds.map((tagId) => ({
          user_id: LOCAL_USER_ID,
          tag_id: tagId,
          associated_id: txId,
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        }))
      );
    }

    return { ok: true };
  }

  const { error: txError } = await supabase.from("transactions").insert({
    id: txId,
    user_id: cloudUserId,
    account_id: input.accountId,
    type: input.type,
    amount: input.amount,
    to_account_id: normalizedToAccount,
    to_amount: normalizedToAmount,
    category_id: normalizedCategoryId,
    title: input.title?.trim() || null,
    description: input.description?.trim() || null,
    date_time: normalizedDateIso,
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  });

  if (txError) {
    const isAuthError =
      txError.code === "PGRST301" ||
      txError.message.toLowerCase().includes("jwt");
    return {
      ok: false,
      sessionExpired: isAuthError,
      error: `Lỗi tạo giao dịch: ${txError.message}`,
    };
  }

  if (input.tagIds.length > 0) {
    const tagRows = input.tagIds.map((tagId) => ({
      user_id: cloudUserId,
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
      return {
        ok: false,
        error: `Đã tạo giao dịch nhưng lỗi gắn tag: ${tagError.message}`,
      };
    }
  }

  return { ok: true };
}

export async function updateTransaction(
  id: string,
  input: TransactionInput
): Promise<ActionResult> {
  const validationError = validateTxInput(input);
  if (validationError) return { ok: false, error: validationError };

  const nowIso = new Date().toISOString();
  const normalizedToAccount =
    input.type === "TRANSFER" ? input.toAccountId ?? null : null;
  const normalizedToAmount =
    input.type === "TRANSFER"
      ? input.toAmount && input.toAmount > 0
        ? input.toAmount
        : input.amount
      : null;
  const normalizedCategoryId =
    input.type === "TRANSFER" ? null : input.categoryId || null;
  const normalizedDateIso = new Date(input.dateTimeIso).toISOString();

  const user = await getCurrentUser();
  if (!user) {
    const existing = await localGetById("transactions", id);
    if (!existing) {
      return { ok: false, error: "Không tìm thấy giao dịch trong dữ liệu cục bộ." };
    }
    await localPutOne("transactions", {
      ...existing,
      account_id: input.accountId,
      type: input.type,
      amount: input.amount,
      to_account_id: normalizedToAccount,
      to_amount: normalizedToAmount,
      category_id: normalizedCategoryId,
      title: input.title?.trim() || null,
      description: input.description?.trim() || null,
      date_time: normalizedDateIso,
      updated_at: nowIso,
    });

    const activeAssocs = await localGetAllActive("tags_association");
    const existingSet = new Set(
      activeAssocs
        .filter((a) => a.associated_id === id)
        .map((a) => a.tag_id)
    );
    const nextSet = new Set(input.tagIds);
    const toSoftDelete = Array.from(existingSet).filter(
      (tid) => !nextSet.has(tid)
    );
    if (toSoftDelete.length > 0) {
      await localSoftDeleteTxTags(id, toSoftDelete, nowIso);
    }
    if (input.tagIds.length > 0) {
      await localPutMany(
        "tags_association",
        input.tagIds.map((tagId) => ({
          user_id: LOCAL_USER_ID,
          tag_id: tagId,
          associated_id: id,
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        }))
      );
    }

    return { ok: true };
  }

  const { error: txError } = await supabase
    .from("transactions")
    .update({
      account_id: input.accountId,
      type: input.type,
      amount: input.amount,
      to_account_id: normalizedToAccount,
      to_amount: normalizedToAmount,
      category_id: normalizedCategoryId,
      title: input.title?.trim() || null,
      description: input.description?.trim() || null,
      date_time: normalizedDateIso,
      updated_at: nowIso,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (txError) {
    return { ok: false, error: `Lỗi cập nhật giao dịch: ${txError.message}` };
  }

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

  return { ok: true };
}

export async function softDeleteTransaction(id: string): Promise<ActionResult> {
  const nowIso = new Date().toISOString();
  const user = await getCurrentUser();
  if (!user) {
    await localSoftDeleteById("transactions", id, nowIso);
    await localSoftDeleteTxTags(id, null, nowIso);
    return { ok: true };
  }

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

  return { ok: true };
}

// --- ACCOUNTS ---
export async function saveAccount(input: {
  id?: string;
  name: string;
  currency: string;
  colorHex: string;
  icon?: string | null;
  includeInBalance: boolean;
  orderNum?: number;
}): Promise<ActionResult> {
  if (!input.name.trim()) {
    return { ok: false, error: "Tên tài khoản không được để trống." };
  }

  const nowIso = new Date().toISOString();
  const colorInt = hexToArgbInt(input.colorHex);
  const currency = input.currency.trim().toUpperCase() || "VND";

  const user = await getCurrentUser();
  if (!user) {
    if (input.id) {
      const existing = await localGetById("accounts", input.id);
      if (!existing) {
        return { ok: false, error: "Không tìm thấy tài khoản cục bộ." };
      }
      await localPutOne("accounts", {
        ...existing,
        name: input.name.trim(),
        currency,
        color: colorInt,
        icon: input.icon ?? null,
        include_in_balance: input.includeInBalance,
        updated_at: nowIso,
      });
    } else {
      await localPutOne("accounts", {
        id: crypto.randomUUID(),
        user_id: LOCAL_USER_ID,
        name: input.name.trim(),
        currency,
        color: colorInt,
        icon: input.icon ?? "account",
        include_in_balance: input.includeInBalance,
        order_num: input.orderNum ?? 99,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      });
    }
    return { ok: true };
  }

  if (input.id) {
    const { error } = await supabase
      .from("accounts")
      .update({
        name: input.name.trim(),
        currency,
        color: colorInt,
        icon: input.icon ?? null,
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
      currency,
      color: colorInt,
      icon: input.icon ?? "account",
      include_in_balance: input.includeInBalance,
      order_num: input.orderNum ?? 99,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });
    if (error) return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function softDeleteAccount(id: string): Promise<ActionResult> {
  const nowIso = new Date().toISOString();
  const user = await getCurrentUser();
  if (!user) {
    await localSoftDeleteById("accounts", id, nowIso);
    return { ok: true };
  }

  const { error } = await supabase
    .from("accounts")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// --- CATEGORIES ---
export async function saveCategory(input: {
  id?: string;
  name: string;
  colorHex: string;
  icon?: string | null;
  orderNum?: number;
}): Promise<ActionResult> {
  if (!input.name.trim()) {
    return { ok: false, error: "Tên danh mục không được để trống." };
  }

  const nowIso = new Date().toISOString();
  const colorInt = hexToArgbInt(input.colorHex);

  const user = await getCurrentUser();
  if (!user) {
    if (input.id) {
      const existing = await localGetById("categories", input.id);
      if (!existing) {
        return { ok: false, error: "Không tìm thấy danh mục cục bộ." };
      }
      await localPutOne("categories", {
        ...existing,
        name: input.name.trim(),
        color: colorInt,
        icon: input.icon ?? null,
        updated_at: nowIso,
      });
    } else {
      await localPutOne("categories", {
        id: crypto.randomUUID(),
        user_id: LOCAL_USER_ID,
        name: input.name.trim(),
        color: colorInt,
        icon: input.icon ?? "category",
        order_num: input.orderNum ?? 99,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      });
    }
    return { ok: true };
  }

  if (input.id) {
    const { error } = await supabase
      .from("categories")
      .update({
        name: input.name.trim(),
        color: colorInt,
        icon: input.icon ?? null,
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
      icon: input.icon ?? "category",
      order_num: input.orderNum ?? 99,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });
    if (error) return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function softDeleteCategory(id: string): Promise<ActionResult> {
  const nowIso = new Date().toISOString();
  const user = await getCurrentUser();
  if (!user) {
    await localSoftDeleteById("categories", id, nowIso);
    return { ok: true };
  }

  const { error } = await supabase
    .from("categories")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// --- BUDGETS ---
export async function saveBudget(input: {
  id?: string;
  name: string;
  amount: number;
  categoryIds: string[];
  accountIds: string[];
  orderId?: number;
}): Promise<ActionResult> {
  if (!input.name.trim()) {
    return { ok: false, error: "Tên ngân sách không được để trống." };
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { ok: false, error: "Hạn mức ngân sách phải lớn hơn 0." };
  }

  const nowIso = new Date().toISOString();
  const user = await getCurrentUser();
  if (!user) {
    if (input.id) {
      const existing = await localGetById("budgets", input.id);
      if (!existing) {
        return { ok: false, error: "Không tìm thấy ngân sách cục bộ." };
      }
      await localPutOne("budgets", {
        ...existing,
        name: input.name.trim(),
        amount: input.amount,
        category_ids: input.categoryIds,
        account_ids: input.accountIds,
        updated_at: nowIso,
      });
    } else {
      await localPutOne("budgets", {
        id: crypto.randomUUID(),
        user_id: LOCAL_USER_ID,
        name: input.name.trim(),
        amount: input.amount,
        category_ids: input.categoryIds,
        account_ids: input.accountIds,
        order_id: input.orderId ?? 99,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      });
    }
    return { ok: true };
  }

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

  return { ok: true };
}

export async function softDeleteBudget(id: string): Promise<ActionResult> {
  const nowIso = new Date().toISOString();
  const user = await getCurrentUser();
  if (!user) {
    await localSoftDeleteById("budgets", id, nowIso);
    return { ok: true };
  }

  const { error } = await supabase
    .from("budgets")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function softDeleteAllUserData(): Promise<ActionResult> {
  const nowIso = new Date().toISOString();
  const user = await getCurrentUser();
  if (!user) {
    await localSoftDeleteAll(nowIso);
    return { ok: true };
  }

  const payload = { deleted_at: nowIso, updated_at: nowIso };

  // Reverse dependency order (tier 4 -> tier 1)
  const steps: {
    table: string;
    run: () => PromiseLike<{ error: { message: string } | null }>;
  }[] = [
    {
      table: "tags_association",
      run: () =>
        supabase
          .from("tags_association")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "transactions",
      run: () =>
        supabase
          .from("transactions")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "loan_records",
      run: () =>
        supabase
          .from("loan_records")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "budgets",
      run: () =>
        supabase
          .from("budgets")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "loans",
      run: () =>
        supabase
          .from("loans")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "planned_payment_rules",
      run: () =>
        supabase
          .from("planned_payment_rules")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "exchange_rates",
      run: () =>
        supabase
          .from("exchange_rates")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "tags",
      run: () =>
        supabase
          .from("tags")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "categories",
      run: () =>
        supabase
          .from("categories")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
    {
      table: "accounts",
      run: () =>
        supabase
          .from("accounts")
          .update(payload)
          .eq("user_id", user.id)
          .is("deleted_at", null),
    },
  ];

  for (const step of steps) {
    const { error } = await step.run();
    if (error) {
      return {
        ok: false,
        error: `Lỗi xóa mềm bảng ${step.table}: ${error.message}`,
      };
    }
  }

  return { ok: true };
}
