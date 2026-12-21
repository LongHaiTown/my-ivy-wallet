# Changelog

All notable changes to **My Ivy Wallet** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [desktop-v0.2.0] - 2026-12-21

### Added
- **Desktop EN/VI Localization (`#8`, PR `#12`):** Zero-dependency typed TypeScript i18n (`desktop/src/lib/i18n/`) with instant EN/VI switching in Settings and Login, persisted in `localStorage`, and locale-aware currency, date, and financial period formatting.
- **Desktop Live Amount Formatting (`#5`, PR `#10`):** Reusable `AmountInput` component (`desktop/src/components/ui/amount-input.tsx`) with live thousand-separator formatting, caret preservation during mid-string edits, decimal & EN/VI paste handling, and raw numeric persistence across Transaction and Budget forms.
- **Desktop UI Guardrails:** Added `desktop/AGENTS.md` enforcing semantic token usage and component reuse.

### Changed
- **Desktop UI Foundation (`#7`, PR `#9`):** Adopted `shadcn/ui` + Radix UI + Tailwind v4 (`17` source-owned primitives in `desktop/src/components/ui/`), semantic Ivy Light/Dark tokens (`@theme inline`), offline-bundled variable fonts (`Inter` + `JetBrains Mono`), collapsible desktop `AppShell` sidebar (replacing legacy `AppHeader`), `EmptyState`, `DashboardSkeleton`, `AlertDialog` confirmations (removing all `window.confirm()` calls), and `Sonner` toast notifications.

### Compatibility
- **Supabase Schema:** `supabase/schema_v1.sql` (unchanged)
- **Android Room DB:** `v131` (unchanged)

## [0.1.0] - 2026-12-18

### Added
- Initial **My Ivy Wallet Desktop PC App** (Tauri v2 + Rust + React 19 + Tailwind CSS v4) with Offline-First IndexedDB storage (10 tables), optional self-hosted Supabase 2-way sync, Android-synced Ivy colors and 80 SVG icons, 4-step Import/Export Wizard (`.zip` UTF-16 / `.json` / `.csv`), and Windows System Tray support.
- Android Room Migration (`v130 → v131`), bidirectional `SupabaseSyncEngine`, WorkManager background sync, and one-tap `HomeCloudSyncBar` (PR `#1`–`#4`).
