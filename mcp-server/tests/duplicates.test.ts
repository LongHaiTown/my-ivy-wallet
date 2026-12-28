import { describe, expect, it } from "vitest";
import {
  detectDuplicateTransactions,
  findPotentialDuplicatesForCandidate,
} from "../src/domain/duplicates.js";
import type { TransactionLike } from "../src/domain/balances.js";

const BASE: TransactionLike = {
  id: "tx-0",
  account_id: "acc-cc",
  type: "EXPENSE",
  amount: 290_000,
  to_account_id: null,
  to_amount: null,
  title: "Google Colab Pro",
  description: null,
  date_time: "2026-09-12T05:00:00.000Z",
  category_id: "cat-study",
  due_date: null,
  deleted_at: null,
};

describe("duplicate detection domain helpers", () => {
  it("flags near-duplicate transactions 3 days apart with small FX amount drift", () => {
    const txs: TransactionLike[] = [
      { ...BASE, id: "t1", amount: 290_000, date_time: "2026-09-12T05:00:00.000Z" },
      { ...BASE, id: "t2", amount: 290_600, date_time: "2026-09-15T06:00:00.000Z" },
      // Unrelated transaction 10 days later
      {
        ...BASE,
        id: "t3",
        amount: 290_000,
        title: "Grab Food",
        category_id: "cat-food",
        date_time: "2026-09-25T05:00:00.000Z",
      },
    ];

    const pairs = detectDuplicateTransactions(txs, {
      windowDays: 5,
      amountTolerance: 0.05,
      timeZone: "Asia/Ho_Chi_Minh",
    });

    expect(pairs).toHaveLength(1);
    expect(pairs[0].first.id).toBe("t1");
    expect(pairs[0].second.id).toBe("t2");
    expect(pairs[0].days_apart).toBe(3);
    expect(pairs[0].amount_diff).toBe(600);
  });

  it("ignores soft-deleted transactions and catches pre-insert candidates", () => {
    const existing: TransactionLike[] = [
      { ...BASE, id: "t1", amount: 250_000, title: "An toi", date_time: "2026-12-27T12:00:00.000Z" },
      {
        ...BASE,
        id: "t2",
        amount: 250_000,
        title: "An toi",
        date_time: "2026-12-27T12:00:00.000Z",
        deleted_at: "2026-12-27T13:00:00.000Z",
      },
    ];

    const matches = findPotentialDuplicatesForCandidate(
      {
        account_id: "acc-cc",
        type: "EXPENSE",
        amount: 250_000,
        title: "Ăn tối",
        category_id: "cat-study",
        date_time: "2026-12-28T12:00:00.000Z",
      },
      existing,
      { windowDays: 5, amountTolerance: 0.05, timeZone: "Asia/Ho_Chi_Minh" }
    );

    expect(matches).toHaveLength(1);
    expect(matches[0].existing.id).toBe("t1");
  });
});
