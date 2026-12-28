---
name: my-ivy-wallet
description: >-
  Personal finance assistant skill for My Ivy Wallet using the local
  ivy-wallet-mcp server (Supabase PostgreSQL + RLS + Soft Delete).
---

# My Ivy Wallet — Personal Skill Template

> Copy this file to your local agent skills directory (outside git) and fill in
> your own accounts, categories, and tags. Never commit personal financial data
> or spreadsheet IDs to a public repository.

## 1. Personal Wallet Context

### Accounts
- `Cash` (available)
- `Bank` (available)
- `Credit Card` (available; treated as a standard account starting at 0, expenses make balance negative, transfers in bring balance toward 0)
- `Savings` (excluded from available balance)

### Categories
List your active Ivy Wallet categories here so the agent maps natural language accurately without guessing.

### 6 JARS Tags (Classification-only)
- `#nec` — Necessities
- `#ltss` — Long-term Savings for Spending
- `#edu` — Education
- `#play` — Play / Entertainment
- `#ffa` — Financial Freedom Account
- `#give` — Give / Charity

## 2. Workflows

### Quick Log (Natural Language)
1. Parse amount, type (`INCOME` / `EXPENSE` / `TRANSFER`), account, category, JARS tag, and date/time.
2. Call `add_transaction` or `add_transfer` with `dry_run: true`.
3. Present a concise preview (amount, account, category, tag, local time, projected balance, and any duplicate warnings).
4. **Wait for explicit user confirmation** before calling the write tool with `dry_run: false`.
5. Report the verified post-write account balance returned by the tool.

### Audit & Duplicate Check
1. Use `list_accounts`, `get_transactions`, `get_monthly_summary`, `get_spending_breakdown`, `get_budget_progress`, and `detect_duplicates`.
2. Never compute balances or totals manually with LLM arithmetic — always rely on the deterministic numbers returned by `ivy-wallet-mcp`.

## 3. Mandatory Safety Guardrails
1. **Confirm before every write/update/soft-delete:** Always preview first (`dry_run: true`) and wait for user approval.
2. **Soft-delete only:** Never run raw SQL `DELETE` statements. Always use `soft_delete_transaction`.
3. **Verify after write:** Always show the before and verified-after balance from the tool response.
