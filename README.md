# My Ivy Wallet

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Android: Kotlin & Compose](https://img.shields.io/badge/Android-Kotlin%20%2B%20Compose-7F52FF?logo=kotlin&logoColor=white)](app/)
[![Desktop: Tauri v2](https://img.shields.io/badge/Desktop-Tauri%20v2%20%2B%20Rust-FFC131?logo=tauri&logoColor=black)](desktop/)
[![Sync: Self-Hosted Supabase](https://img.shields.io/badge/Sync-Supabase%20PostgreSQL-3ECF8E?logo=supabase&logoColor=white)](supabase/schema_v1.sql)

> **An independent, actively developed fork of [Ivy Wallet](https://github.com/Ivy-Apps/ivy-wallet) (archived Nov 2024).**  
> Built to preserve Ivy Wallet's **offline-first** personal finance experience on Android while adding **bring-your-own Supabase 2-way sync**, a native **Desktop PC app (Tauri v2)**, and an **AI-First / Local MCP** roadmap.

---

## Overview & Architecture

**My Ivy Wallet** keeps your financial data 100% under your control:

- **Offline-First by Default:** Both the Android app (Room SQLite) and Desktop app (IndexedDB) work without an account or internet connection.
- **Bring-Your-Own Cloud Sync:** Optionally connect your own free [Supabase](https://supabase.com) PostgreSQL project with strict Row Level Security (`auth.uid() = user_id`) to sync across Android and Desktop.
- **AI-First Vision (Planned):** Designed from the database layer up so your local AI agents (Antigravity, Claude Code, Cursor, Claude Desktop) can safely query analytics and log transactions via a **Local MCP Server (`ivy-wallet-mcp`)**.

```mermaid
flowchart LR
    Android["Android App\nKotlin + Compose\nRoom DB v131 (Offline-First)"]
    Supabase["Your Supabase Project\nPostgreSQL (10 tables) + RLS\nEmail/Password Auth"]
    Desktop["Desktop PC App\nTauri v2 + Rust + React\nIndexedDB (Offline-First)"]
    MCP["Local AI Agents (Planned)\nAntigravity / Claude Code / Cursor\nvia ivy-wallet-mcp"]

    Android <-->|"2-Way Delta Sync\n(updated_at / deleted_at)"| Supabase
    Desktop <-->|"Optional Cloud Sync\nor .zip/.json/.csv Backup"| Supabase
    MCP -.->|"User JWT + RLS\n(Read & Safe Write)"| Supabase
```

---

## Implemented Features

### 1. Android App (`app/`, `feature/`, `shared/`)
- **Room Database Migration (`v130 → v131`):** Added UTC sync metadata (`created_at`, `updated_at`, `deleted_at`) across all 10 active business tables with soft-delete support so deletions propagate cleanly across devices.
- **Bidirectional Supabase Sync Engine (`SupabaseSyncEngine`):**
  - Delta push/pull ordered by foreign-key dependencies (accounts/categories/tags/exchange rates → planned rules/loans/budgets → loan records → transactions/tag associations).
  - Conflict resolution via Last-Write-Wins (`updated_at` UTC) and soft deletes (`deleted_at`).
  - Background periodic & on-demand sync via **WorkManager** (`SupabaseSyncWorker`, `SupabaseSyncScheduler`).
  - **Settings → Cloud Sync UI (`CloudSyncSection`):** Sign in with your Supabase Email/Password account, trigger manual sync, and inspect sync status.
- **Backup & Sync Reliability Fixes:**
  - Auto-detection for UTF-16 / UTF-8 BOM when importing/restoring Ivy backups.
  - Orphan foreign-key & invalid transfer sanitization before cloud push.
  - PostgREST `PGRST102` serialization fix (`encodeDefaults = true`, `explicitNulls = true`).

### 2. Desktop PC App (`desktop/` — Tauri v2 + Rust + React)
- **Offline-First Native App:** Runs standalone via Tauri v2 + WebView2 (`.exe` / `.msi` on Windows) with local **IndexedDB** storage (`10` object stores) — no cloud login required to start.
- **Synced Ivy Design System:** Reuses Ivy Wallet's Light/Dark theme tokens, ARGB account/category color badges, and **80 SVG icons** converted directly from Android vector drawables (`shared/ui`).
- **Core Personal Finance Workflows:** Overview dashboard with charts (Recharts), Transactions management with transfer validation, Accounts / Categories / Tags / Budgets management, and Settings (`localStorage` preferences, privacy hide-balance shortcut `Ctrl+H`, financial month start day).
- **Android-Compatible Backup & Import Wizard:**
  - 4-step Import Wizard supporting Android Ivy `.zip` (UTF-16) / `.json`, Desktop Cloud JSON, and Ivy CSV (Android 15-column & Desktop 11-column) with dry-run preview and `merge` / `replace` modes.
  - Native Windows **Save As** export (`tauri-plugin-dialog`) for CSV (UTF-8 BOM for Excel), Desktop JSON, and Android-compatible `.zip` backup.
- **Desktop Integration:** System Tray icon with configurable `Close to Tray` behavior.
- **Optional Supabase Cloud Sync:** Sign in at onboarding or anytime in **Settings → Cloud Sync** to push local offline data to Supabase, pull/cache cloud data locally, or sign back out to offline mode.

---

## Self-Hosted Supabase Sync Setup

Each user hosts their own Supabase instance — **there is no shared third-party server**. Follow these steps to enable 2-way sync between Android and Desktop:

### Step 1: Create a Supabase Project
1. Sign up or log in at [supabase.com](https://supabase.com) and click **New Project**.
2. Choose a name, database password, and region, then wait for the project to initialize.

### Step 2: Apply the Database Schema & RLS Policies
1. In your Supabase Dashboard, open **SQL Editor → New Query**.
2. Copy the entire contents of [`supabase/schema_v1.sql`](supabase/schema_v1.sql) and click **Run**.
3. This creates all **10 synced tables** (`accounts`, `categories`, `tags`, `planned_payment_rules`, `loans`, `loan_records`, `budgets`, `transactions`, `tags_association`, `exchange_rates`), foreign-key & delta-sync indexes, and strict **Row Level Security (RLS)** policies (`auth.uid() = user_id`).

### Step 3: Configure Authentication (Single-User Recommended)
1. Go to **Authentication → Providers** and ensure **Email** is enabled.
2. Go to **Authentication → Users → Add user → Create new user** to create your personal email & password (check **Auto Confirm User**).
3. *(Recommended for personal use)* Under **Authentication → Sign In / Providers**, disable **Allow new users to sign up** so only your account can access the project.

### Step 4: Copy Your API Credentials
1. Go to **Project Settings → API** (or **API Keys**).
2. Copy:
   - **Project URL** (e.g. `https://<your-project-ref>.supabase.co`)
   - **Publishable Key** (`sb_publishable_...`, or legacy `anon` public key)
   > **Security note:** Never put your `service_role` / `secret` key in the Android or Desktop apps. RLS protects your data using your authenticated user JWT.

### Step 5: Connect Android & Desktop

#### Android Configuration
1. Open [`shared/data/core/src/main/java/com/ivy/data/sync/SupabaseConfig.kt`](shared/data/core/src/main/java/com/ivy/data/sync/SupabaseConfig.kt) and replace `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` with your own values:
   ```kotlin
   object SupabaseConfig {
       const val SUPABASE_URL = "https://<your-project-ref>.supabase.co"
       const val SUPABASE_PUBLISHABLE_KEY = "sb_publishable_..."
   }
   ```
2. Build and install the Android app (see [Getting Started](#getting-started)).
3. Inside the app, open **Settings → Cloud Sync**, sign in with your Supabase Email & Password, and tap **Sync Now**.

#### Desktop Configuration
1. Copy `desktop/.env.example` to `desktop/.env`:
   ```bash
   cp desktop/.env.example desktop/.env
   ```
2. Fill in your Supabase credentials in `desktop/.env`:
   ```env
   VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   *(If you skip this file, the Desktop app still launches and works in 100% Offline mode.)*
3. Launch the Desktop app and sign in via the welcome screen's **Cloud Sync** option or **Settings → Cloud Sync**.

---

## Getting Started (Build & Run)

### Android App

**Requirements:**
- JDK **17+**
- Android Studio (latest stable) with Android SDK **35** (compileSdk) & **36** (targetSdk)

**Commands:**
```bash
# Build Debug APK
./gradlew :app:assembleDebug --console=plain

# Run sync unit tests
./gradlew :shared:data:core:testDebugUnitTest --console=plain
```

### Desktop PC App (`desktop/`)

**Requirements:**
- Node.js **20+** & **pnpm** (`10.x`)
- **Rust** toolchain (`rustc` / `cargo`) — required for Tauri native build
- On Windows: **Microsoft Visual Studio C++ Build Tools** (Desktop development with C++ workload) & WebView2

**Commands:**
```bash
cd desktop
pnpm install

# Run frontend in browser (offline/cloud preview)
pnpm dev

# Type-check & production frontend build
pnpm build

# Run native Tauri desktop app in dev mode
pnpm tauri dev

# Build native installer (.msi / .exe on Windows)
pnpm tauri build
```

---

## Roadmap: AI-First & Local MCP (`ivy-wallet-mcp`)

The next major milestone transforms **My Ivy Wallet** into an **AI-First personal finance workspace** where your own local AI assistant (Antigravity, Claude Code, Cursor, Claude Desktop) interacts directly with your self-hosted Supabase database via the **Model Context Protocol (MCP)**.

### Planned Architecture (2 Layers)
1. **Local MCP Server (`ivy-wallet-mcp` — TypeScript / Node.js):**
   - Authenticates strictly with your Supabase user JWT + RLS (never `service_role`).
   - **Read & Analytics Tools:**
     - `get_balances` — Per-account balances separating spendable balance (`include_in_balance = true`) vs. savings and total net worth.
     - `get_monthly_summary` — Monthly income, expenses, net cash flow, and savings rate (`YYYY-MM`).
     - `get_budget_progress` — Budget usage and remaining daily allowance.
     - `search_transactions` — Filter by date range, account, category, tag, type, or keyword.
     - `get_spending_breakdown` — Spending grouped by category or tag system (e.g. 6-JARS tags).
   - **Safe Write Tools (Android Sync–Compatible):**
     - `add_transaction`, `add_transfer`, `update_transaction` — Always generate valid UUIDs and UTC `updated_at` timestamps so changes sync seamlessly back to Android and Desktop.
     - `soft_delete_transaction` — Soft-deletes (`deleted_at = NOW()`) instead of hard `DELETE` to preserve sync integrity.
     - `bulk_import_transactions` — Batch-insert user-reviewed entries from receipt images or bank CSV statements with deduplication.
2. **Personal Agent Skill (`my-ivy-wallet`):**
   - Teaches local AI agents your personal accounts, categories, tagging rules (such as 6-JARS), and enforces safety guardrails (always summarize & ask for user confirmation before any write/delete; never hard-delete; exclude future planned transactions from current balance calculations).

---

## Project Structure

```text
my-ivy-wallet/
├── app/                # Android application entry point
├── feature/            # Android feature modules (home, transactions, settings/CloudSyncSection, budgets, ...)
├── shared/
│   ├── data/core/      # Room DB v131, SyncDao, SupabaseSyncEngine, WorkManager sync worker
│   └── ui/             # Ivy Design System, themes, and vector drawable icons
├── desktop/            # Native Desktop PC App (Tauri v2 + Rust + Vite/React/TypeScript)
│   ├── src/            # React UI, IndexedDB offline store, Supabase client, import/export
│   └── src-tauri/      # Rust commands (ZIP/CSV/JSON I/O, System Tray, window lifecycle)
├── supabase/
│   └── schema_v1.sql   # Self-hosted PostgreSQL schema (10 tables + RLS + indexes)
├── docs/               # Upstream developer guidelines and learning resources
└── LICENSE             # GNU General Public License v3.0
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Android** | Kotlin `2.0.20`, Jetpack Compose `1.6.8`, Material 3, Room `2.6.1`, Hilt `2.52`, Ktor `2.3.12`, WorkManager `2.9.1`, Kotlinx Serialization, Arrow, Coroutines & Flow |
| **Desktop PC** | Tauri v2 (Rust), Vite `6`, React `19`, TypeScript `5.8`, Tailwind CSS v4, Recharts, `@supabase/supabase-js`, IndexedDB |
| **Cloud Sync** | Self-hosted Supabase (PostgreSQL, PostgREST, GoTrue Email/Password Auth, Row Level Security) |

---

## License & Attribution

This project is licensed under the **GNU General Public License v3.0** — see [LICENSE](LICENSE) for details.

**My Ivy Wallet** is an independent fork of [Ivy-Apps/ivy-wallet](https://github.com/Ivy-Apps/ivy-wallet) and is not affiliated with or endorsed by Ivy Apps Ltd. Full credit and gratitude go to the original Ivy Wallet creators, designers, and open-source contributors who built the foundation of this app.
