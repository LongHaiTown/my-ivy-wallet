import { normalizeText } from "./resolvers.js";
import {
  calendarDaysBetween,
  getConfiguredTimezone,
  toLocalDateString,
} from "./timezone.js";
import type { TransactionLike } from "./balances.js";

export interface DuplicateOptions {
  accountId?: string;
  fromDate?: string; // YYYY-MM-DD in timeZone
  toDate?: string; // YYYY-MM-DD in timeZone
  windowDays?: number; // default 5
  amountTolerance?: number; // relative tolerance, default 0.05 (5%)
  minScore?: number; // default 0.55
  limit?: number; // default 30
  timeZone?: string;
}

export interface DuplicateCandidateTx {
  id: string;
  local_date: string;
  date_time: string;
  account_id: string;
  type: string;
  amount: number;
  title: string | null;
  category_id: string | null;
}

export interface DuplicatePair {
  first: DuplicateCandidateTx;
  second: DuplicateCandidateTx;
  days_apart: number;
  amount_diff: number;
  amount_diff_percent: number;
  similarity_score: number; // 0..1
  reason: string;
}

export interface NewTransactionCandidate {
  account_id: string;
  to_account_id?: string | null;
  type: string;
  amount: number;
  title?: string | null;
  category_id?: string | null;
  date_time: string; // ISO UTC
}

function tokenize(text: string | null | undefined): Set<string> {
  if (!text) return new Set();
  const norm = normalizeText(text);
  const tokens = norm.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function scorePair(
  a: { amount: number; title: string | null; category_id: string | null },
  b: { amount: number; title: string | null; category_id: string | null },
  daysApart: number,
  windowDays: number,
  amountDiffRatio: number,
  amountTolerance: number
): { score: number; reason: string } {
  const titleA = normalizeText(a.title ?? "");
  const titleB = normalizeText(b.title ?? "");
  const exactTitle = titleA.length > 0 && titleA === titleB;
  const tokenSim = exactTitle ? 1 : jaccardSimilarity(tokenize(a.title), tokenize(b.title));
  const sameCategory =
    a.category_id !== null && b.category_id !== null && a.category_id === b.category_id;

  const amountScore =
    amountTolerance > 0 ? Math.max(0, 1 - amountDiffRatio / amountTolerance) : amountDiffRatio === 0 ? 1 : 0;
  const dateScore =
    windowDays > 0 ? Math.max(0, 1 - daysApart / (windowDays + 1)) : daysApart === 0 ? 1 : 0;

  const score =
    Math.round(
      (amountScore * 0.4 +
        tokenSim * 0.35 +
        (sameCategory ? 0.15 : 0) +
        dateScore * 0.1) *
        100
    ) / 100;

  const reasons: string[] = [];
  if (amountDiffRatio === 0) {
    reasons.push("exact amount");
  } else {
    reasons.push(`amount within ${(amountDiffRatio * 100).toFixed(2)}%`);
  }
  reasons.push(daysApart === 0 ? "same day" : `${daysApart}d apart`);
  if (exactTitle) {
    reasons.push("same title");
  } else if (tokenSim >= 0.5) {
    reasons.push("similar title");
  }
  if (sameCategory) {
    reasons.push("same category");
  }

  return { score, reason: reasons.join(", ") };
}

/**
 * Scans a list of transactions for potential duplicate entries on the same account
 * and type within `windowDays` and relative `amountTolerance`.
 */
export function detectDuplicateTransactions(
  transactions: TransactionLike[],
  options?: DuplicateOptions
): DuplicatePair[] {
  const windowDays = Math.max(0, options?.windowDays ?? 5);
  const amountTolerance = Math.max(0, options?.amountTolerance ?? 0.05);
  const minScore = options?.minScore ?? 0.55;
  const limit = options?.limit ?? 30;
  const timeZone = options?.timeZone ?? getConfiguredTimezone();

  const filtered: DuplicateCandidateTx[] = [];
  for (const tx of transactions) {
    if (tx.deleted_at !== null || !tx.date_time) continue;
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;

    if (
      options?.accountId &&
      tx.account_id !== options.accountId &&
      tx.to_account_id !== options.accountId
    ) {
      continue;
    }

    const localDate = toLocalDateString(tx.date_time, timeZone);
    if (options?.fromDate && localDate < options.fromDate) continue;
    if (options?.toDate && localDate > options.toDate) continue;

    filtered.push({
      id: tx.id,
      local_date: localDate,
      date_time: tx.date_time,
      account_id: tx.account_id,
      type: tx.type,
      amount: amt,
      title: tx.title,
      category_id: tx.category_id,
    });
  }

  // Sort chronologically for deterministic pair ordering
  filtered.sort((a, b) => a.date_time.localeCompare(b.date_time));

  const pairs: DuplicatePair[] = [];
  for (let i = 0; i < filtered.length; i++) {
    const a = filtered[i];
    for (let j = i + 1; j < filtered.length; j++) {
      const b = filtered[j];
      const daysApart = calendarDaysBetween(a.local_date, b.local_date);
      if (daysApart > windowDays) {
        // Because list is sorted by date_time, once local_date exceeds windowDays + 1 we can break
        if (daysApart > windowDays + 1) break;
        continue;
      }

      if (a.account_id !== b.account_id || a.type !== b.type) continue;

      const maxAmt = Math.max(a.amount, b.amount);
      const amountDiff = Math.abs(a.amount - b.amount);
      const ratio = maxAmt > 0 ? amountDiff / maxAmt : 0;
      if (ratio > amountTolerance) continue;

      const { score, reason } = scorePair(
        a,
        b,
        daysApart,
        windowDays,
        ratio,
        amountTolerance
      );

      // Require semantic match (score >= minScore) so unrelated expenses with same round amount don't flood results
      if (score < minScore) continue;

      pairs.push({
        first: a,
        second: b,
        days_apart: daysApart,
        amount_diff: Math.round(amountDiff * 10000) / 10000,
        amount_diff_percent: Math.round(ratio * 10000) / 100,
        similarity_score: score,
        reason,
      });
    }
  }

  pairs.sort((a, b) => b.similarity_score - a.similarity_score);
  return limit > 0 ? pairs.slice(0, limit) : pairs;
}

/**
 * Checks whether a new candidate transaction looks like a duplicate of any existing
 * transaction within `windowDays` and `amountTolerance`.
 */
export function findPotentialDuplicatesForCandidate(
  candidate: NewTransactionCandidate,
  existingTransactions: TransactionLike[],
  options?: { windowDays?: number; amountTolerance?: number; timeZone?: string }
): Array<{
  existing: DuplicateCandidateTx;
  days_apart: number;
  amount_diff: number;
  amount_diff_percent: number;
  similarity_score: number;
  reason: string;
}> {
  const windowDays = Math.max(0, options?.windowDays ?? 5);
  const amountTolerance = Math.max(0, options?.amountTolerance ?? 0.05);
  const timeZone = options?.timeZone ?? getConfiguredTimezone();
  const candLocalDate = toLocalDateString(candidate.date_time, timeZone);

  const matches: Array<{
    existing: DuplicateCandidateTx;
    days_apart: number;
    amount_diff: number;
    amount_diff_percent: number;
    similarity_score: number;
    reason: string;
  }> = [];

  for (const tx of existingTransactions) {
    if (tx.deleted_at !== null || !tx.date_time) continue;
    if (tx.account_id !== candidate.account_id || tx.type !== candidate.type) continue;
    if (
      candidate.type === "TRANSFER" &&
      candidate.to_account_id &&
      tx.to_account_id !== candidate.to_account_id
    ) {
      continue;
    }

    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;

    const txLocalDate = toLocalDateString(tx.date_time, timeZone);
    const daysApart = calendarDaysBetween(candLocalDate, txLocalDate);
    if (daysApart > windowDays) continue;

    const maxAmt = Math.max(amt, candidate.amount);
    const amountDiff = Math.abs(amt - candidate.amount);
    const ratio = maxAmt > 0 ? amountDiff / maxAmt : 0;
    if (ratio > amountTolerance) continue;

    const { score, reason } = scorePair(
      {
        amount: candidate.amount,
        title: candidate.title ?? null,
        category_id: candidate.category_id ?? null,
      },
      { amount: amt, title: tx.title, category_id: tx.category_id },
      daysApart,
      windowDays,
      ratio,
      amountTolerance
    );

    if (score >= 0.55 || (amountDiff === 0 && daysApart === 0)) {
      matches.push({
        existing: {
          id: tx.id,
          local_date: txLocalDate,
          date_time: tx.date_time,
          account_id: tx.account_id,
          type: tx.type,
          amount: amt,
          title: tx.title,
          category_id: tx.category_id,
        },
        days_apart: daysApart,
        amount_diff: Math.round(amountDiff * 10000) / 10000,
        amount_diff_percent: Math.round(ratio * 10000) / 100,
        similarity_score: score,
        reason,
      });
    }
  }

  matches.sort((a, b) => b.similarity_score - a.similarity_score);
  return matches;
}
