# AGENTS.md — My Ivy Wallet Desktop (`desktop/`)

UI and engineering conventions for AI agents working on the Tauri v2 + React + TypeScript desktop app.

## 1. UI Design Foundation
- **Component Library:** `shadcn/ui` (source-owned primitives in `src/components/ui/`). Do **not** introduce a second heavy UI library (no Mantine, MUI, or Ant Design).
- **Layout Patterns:** Reusable shell and state components live in `src/components/layout/` (`AppShell`, `EmptyState`, `DashboardSkeleton`).
- **Design Tokens:** All semantic colors, radii, and fonts are defined in `src/index.css` (`:root`, `.dark`, `@theme inline`).
  - **Do not hardcode hex colors** (`#5C3DF5`, `#12B880`, `#F53D3D`, etc.) in components. Use semantic Tailwind tokens (`bg-primary`, `text-income`, `text-expense`, `text-transfer`, `text-warning`, `bg-card`, `border-border`, `text-muted-foreground`, `bg-destructive`).
  - Exception: dynamic user-chosen ARGB colors for Accounts and Categories (`argbIntToHex(...)` + `getContrastColor(...)`).
- **Icons:**
  - Use `lucide-react` for all UI chrome (navigation, actions, toolbar, dialogs, status badges).
  - Use `IvyIcon` / `IvyColorBadge` (`src/components/IvyIcon.tsx`) exclusively for Android-synced Account and Category domain icons.
- **Typography:** Offline-bundled `@fontsource-variable/inter` (`font-sans`) and `@fontsource-variable/jetbrains-mono` (`font-mono`) with `tabular-nums` for financial figures.
- **Animations:** Keep motion subtle and functional (Radix/tw-animate-css transitions for `Dialog`, `AlertDialog`, `DropdownMenu`, `Tooltip`, `Sonner`, and collapsible `Sidebar`). Avoid decorative/heavy animation libraries on financial workflows.

## 2. Mandatory UI Rules
1. **Reuse primitives first:** Always compose from `src/components/ui/` (`Button`, `Card`, `Badge`, `Input`, `Label`, `Select`, `Dialog`, `AlertDialog`, `Tabs`, `Switch`, `Table`, `Skeleton`, `Tooltip`, `DropdownMenu`, `ScrollArea`, `Separator`, `Toaster`). Never rewrite raw overlays or `window.confirm()`.
2. **Keep `ui/` and `layout/` pure:** Do not put Supabase queries, IndexedDB calls, or business rules inside `src/components/ui/`.
3. **Cover all 3 UI states:** Every data view must handle `loading` (Skeleton), `empty` (`EmptyState`), and `error` (`EmptyState variant="error"` or `toast.error`).
4. **Preserve offline-first & Light/Dark parity:** Verify all changes in both Light and Dark themes and across window widths (1024px–1920px).

## 3. Verification
Run before reporting completion:
```bash
cd desktop
pnpm build
```
