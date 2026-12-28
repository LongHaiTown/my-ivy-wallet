# `ivy-wallet-mcp` — Local MCP Server for My Ivy Wallet

A local [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server that lets your local AI agents (**Antigravity**, **Claude Code**, **Cursor**, **Claude Desktop**) safely query, audit, and log transactions in your self-hosted **My Ivy Wallet** Supabase PostgreSQL database (`schema_v1`).

## Security & Sync Guarantees

- **Strict RLS Authentication:** Signs in with your personal Supabase Email/Password (`SUPABASE_ANON_KEY`, never `service_role`) so every read and write is isolated by `auth.uid() = user_id`.
- **Soft-Delete Only:** Never executes a hard `DELETE`. All reads filter `deleted_at IS NULL`; `soft_delete_transaction` sets `deleted_at = NOW(), updated_at = NOW()` on both `transactions` and `tags_association` so Android and Desktop sync remain consistent.
- **Explicit Timezone (`IVY_TIMEZONE`):** Defaults to `Asia/Ho_Chi_Minh` (`+07:00`) for date and monthly grouping so late-evening transactions never shift calendar dates regardless of the host OS timezone.
- **Canonical Balance Formula & 2-Way Transfers:** Matches Ivy Wallet Android and Desktop (`INCOME +amount`, `EXPENSE -amount`, `TRANSFER` both outgoing and incoming with `COALESCE(to_amount, amount)`), excluding planned (`date_time IS NULL`) entries.
- **Safe Writes:** Supports `dry_run=true`, pre-insert duplicate warnings (5-day window, 5% amount tolerance), accent-insensitive Vietnamese/English name resolution, and automatic post-write balance verification.

## Available Tools (10)

### Read & Audit
| Tool | Description |
|---|---|
| `list_accounts` | Active accounts with canonical balances, split into available vs excluded savings. |
| `get_transactions` | Filter transactions by account (2-way transfers included), date range, type, category, tag, or search text. |
| `get_monthly_summary` | Monthly income, expense, net cashflow, and savings rate (`YYYY-MM`). |
| `get_spending_breakdown` | Monthly expense breakdown by `category` or `jar_tag`. |
| `get_budget_progress` | Spending progress against active budgets for a month. |
| `detect_duplicates` | Scan for suspected duplicate entries within configurable day window & amount tolerance. |

### Safe Write
| Tool | Description |
|---|---|
| `add_transaction` | Insert `INCOME` / `EXPENSE` with UUID v4, duplicate guard, `dry_run`, and balance verification. |
| `add_transfer` | Insert `TRANSFER` between two distinct accounts with optional `to_amount` conversion. |
| `update_transaction` | Patch an active transaction, bump `updated_at`, and sync `tags_association`. |
| `soft_delete_transaction` | Soft-delete a transaction and its tag associations (`deleted_at = NOW()`). |

## Setup

```bash
cd mcp-server
pnpm install
pnpm build
pnpm test
```

Copy `.env.example` to `.env` (never commit `.env`) or pass the environment variables directly in your MCP client configuration:

```json
{
  "mcpServers": {
    "ivy-wallet-mcp": {
      "command": "node",
      "args": ["D:/Programing/ivy-wallet/mcp-server/dist/index.js"],
      "env": {
        "SUPABASE_URL": "https://your-project-ref.supabase.co",
        "SUPABASE_ANON_KEY": "your-anon-key",
        "SUPABASE_EMAIL": "you@example.com",
        "SUPABASE_PASSWORD": "your-password",
        "IVY_TIMEZONE": "Asia/Ho_Chi_Minh"
      }
    }
  }
}
```

## Personal Agent Skill

See [`examples/SKILL.template.md`](./examples/SKILL.template.md) for a sanitized template you can copy into your local agent skills directory (outside git) to teach your AI about your personal accounts, categories, JARS tags, and confirmation guardrails.
