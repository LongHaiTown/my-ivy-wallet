import { describe, expect, it } from "vitest";
import {
  computeBalancesReport,
  computeBudgetsProgress,
  computeMonthlySummary,
  computeSpendingBreakdown,
  type AccountLike,
  type BudgetLike,
  type CategoryLike,
  type TagAssociationLike,
  type TagLike,
  type TransactionLike,
} from "../src/domain/balances.js";

const ACCOUNTS: AccountLike[] = [
  {
    id: "acc-bank",
    name: "Bank",
    currency: "VND",
    include_in_balance: true,
    order_num: 1,
    deleted_at: null,
  },
  {
    id: "acc-cc",
    name: "Credit Card",
    currency: "VND",
    include_in_balance: true,
    order_num: 2,
    deleted_at: null,
  },
  {
    id: "acc-saving",
    name: "My Saving",
    currency: "VND",
    include_in_balance: false,
    order_num: 3,
    deleted_at: null,
  },
];

const BASE_TX: TransactionLike = {
  id: "tx-base",
  account_id: "acc-bank",
  type: "EXPENSE",
  amount: 0,
  to_account_id: null,
  to_amount: null,
  title: null,
  description: null,
  date_time: "2026-12-10T10:00:00.000Z",
  category_id: null,
  due_date: null,
  deleted_at: null,
};

describe("balances and analytics domain helpers", () => {
  it("computes canonical balances including 2-way transfers, soft-delete exclusion, and due_date exclusion", () => {
    const txs: TransactionLike[] = [
      // Salary +10,000,000 to Bank
      { ...BASE_TX, id: "t1", account_id: "acc-bank", type: "INCOME", amount: 10_000_000 },
      // Spend 1,500,000 on Credit Card -> Credit Card balance = -1,500,000
      { ...BASE_TX, id: "t2", account_id: "acc-cc", type: "EXPENSE", amount: 1_500_000 },
      // Pay 1,000,000 from Bank -> Credit Card
      {
        ...BASE_TX,
        id: "t3",
        account_id: "acc-bank",
        to_account_id: "acc-cc",
        type: "TRANSFER",
        amount: 1_000_000,
      },
      // Transfer 2,000,000 from Bank -> Saving with explicit to_amount
      {
        ...BASE_TX,
        id: "t4",
        account_id: "acc-bank",
        to_account_id: "acc-saving",
        type: "TRANSFER",
        amount: 2_000_000,
        to_amount: 2_000_000,
      },
      // Reverse transfer 200,000 from Credit Card -> Bank
      {
        ...BASE_TX,
        id: "t5",
        account_id: "acc-cc",
        to_account_id: "acc-bank",
        type: "TRANSFER",
        amount: 200_000,
      },
      // Soft-deleted expense (MUST be ignored)
      {
        ...BASE_TX,
        id: "t6",
        account_id: "acc-bank",
        type: "EXPENSE",
        amount: 5_000_000,
        deleted_at: "2026-12-11T00:00:00.000Z",
      },
      // Planned/due_date transaction with date_time = null (MUST be ignored)
      {
        ...BASE_TX,
        id: "t7",
        account_id: "acc-bank",
        type: "EXPENSE",
        amount: 3_000_000,
        date_time: null,
        due_date: "2026-12-25T00:00:00.000Z",
      },
    ];

    const report = computeBalancesReport(ACCOUNTS, txs);
    const byId = new Map(report.accounts.map((a) => [a.id, a.balance]));

    // Bank: +10M - 1M - 2M + 0.2M = 7.2M
    expect(byId.get("acc-bank")).toBe(7_200_000);
    // Credit Card: 0 - 1.5M + 1M - 0.2M = -700,000
    expect(byId.get("acc-cc")).toBe(-700_000);
    // Saving: +2M
    expect(byId.get("acc-saving")).toBe(2_000_000);

    // Available = Bank + CC = 6.5M; Excluded = Saving = 2M; Net Worth = 8.5M
    expect(report.available_balance).toBe(6_500_000);
    expect(report.excluded_balance).toBe(2_000_000);
    expect(report.total_net_worth).toBe(8_500_000);
  });

  it("computes monthly summary using Asia/Ho_Chi_Minh timezone boundaries", () => {
    const txs: TransactionLike[] = [
      // 2026-11-30T18:00:00Z = 2026-12-01 01:00+07 -> belongs to 2026-12 in VN!
      {
        ...BASE_TX,
        id: "t1",
        type: "EXPENSE",
        amount: 250_000,
        date_time: "2026-11-30T18:00:00.000Z",
      },
      {
        ...BASE_TX,
        id: "t2",
        type: "INCOME",
        amount: 1_000_000,
        date_time: "2026-12-15T05:00:00.000Z",
      },
    ];

    const summary = computeMonthlySummary(txs, "2026-12", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
    expect(summary.income).toBe(1_000_000);
    expect(summary.expense).toBe(250_000);
    expect(summary.net).toBe(750_000);
    expect(summary.savings_rate_percent).toBe(75);
    expect(summary.transaction_count).toBe(2);
  });

  it("computes spending breakdown by category and by JARS tag, plus budget progress", () => {
    const categories: CategoryLike[] = [
      { id: "cat-food", name: "Ăn uống", deleted_at: null },
      { id: "cat-study", name: "Học tập", deleted_at: null },
    ];
    const tags: TagLike[] = [
      { id: "tag-nec", name: "nec", deleted_at: null },
      { id: "tag-edu", name: "edu", deleted_at: null },
    ];
    const tagAssocs: TagAssociationLike[] = [
      { tag_id: "tag-nec", associated_id: "t1", deleted_at: null },
      { tag_id: "tag-edu", associated_id: "t2", deleted_at: null },
      // Soft-deleted association ignored
      { tag_id: "tag-nec", associated_id: "t2", deleted_at: "2026-12-12T00:00:00.000Z" },
    ];
    const budgets: BudgetLike[] = [
      {
        id: "b-food",
        name: "Food Monthly",
        amount: 500_000,
        category_ids: ["cat-food"],
        account_ids: [],
        order_id: 1,
        deleted_at: null,
      },
    ];
    const txs: TransactionLike[] = [
      { ...BASE_TX, id: "t1", type: "EXPENSE", amount: 300_000, category_id: "cat-food" },
      { ...BASE_TX, id: "t2", type: "EXPENSE", amount: 200_000, category_id: "cat-study" },
    ];

    const byCat = computeSpendingBreakdown(
      txs,
      categories,
      tags,
      tagAssocs,
      "2026-12",
      "category",
      { timeZone: "Asia/Ho_Chi_Minh" }
    );
    expect(byCat.total_expense).toBe(500_000);
    expect(byCat.items[0]).toMatchObject({ name: "Ăn uống", amount: 300_000, share_percent: 60 });

    const byTag = computeSpendingBreakdown(
      txs,
      categories,
      tags,
      tagAssocs,
      "2026-12",
      "jar_tag",
      { timeZone: "Asia/Ho_Chi_Minh" }
    );
    expect(byTag.items).toHaveLength(2);
    expect(byTag.items[0]).toMatchObject({ name: "nec", amount: 300_000 });

    const budgetProgress = computeBudgetsProgress(budgets, txs, "2026-12", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
    expect(budgetProgress[0]).toMatchObject({
      name: "Food Monthly",
      spent: 300_000,
      remaining: 200_000,
      percent_used: 60,
      is_over_budget: false,
    });
  });
});
