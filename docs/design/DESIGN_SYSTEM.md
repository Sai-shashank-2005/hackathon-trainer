# DEVQUEST — Design System

## 1. Color Tokens (Semantic + Brand)

| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | Main app background |
| `--bg-surface` | `#FFFFFF` | Cards, panels, tables, modals |
| `--bg-surface-warm` | `#F7F1E7` | Highlighted tips, onboarding callouts (derived from Warm Sand `#EAD7BB`) |
| `--bg-nav-dark` | `#1C294B` | Primary brand navy (sidebar/header accent, primary dark buttons) |
| `--text-primary` | `#0F172A` | Primary body & headings |
| `--text-secondary` | `#475569` | Descriptions, metadata, timestamps |
| `--text-muted` | `#64748B` | Placeholders, disabled labels (large/non-essential) |
| `--border-subtle` | `#E2E8F0` | Card borders, table dividers, inputs |
| `--accent-primary` | `#C85A00` | Primary CTA with `#FFFFFF` text (`>= 4.5:1` AA) |
| `--accent-brand` | `#F58C2C` | Progress bars, XP highlights, dark-surface icons (or `#1C294B` text on `#F58C2C`) |
| `--status-success` | `#15803D` / `#DCFCE7` | Approved, completed, passing CI |
| `--status-warning` | `#B45309` / `#FEF3C7` | Pending review, changes requested, coming soon |
| `--status-danger` | `#B91C1C` / `#FEE2E2` | Rejected, suspended, First Blood/urgent errors |
| `--status-info` | `#1D4ED8` / `#DBEAFE` | In progress, informational announcements |

## 2. Typography Scale

- **Sans**: `Inter, system-ui, sans-serif` | **Mono**: `JetBrains Mono, ui-monospace, monospace` (used for XP numbers with `font-variant-numeric: tabular-nums`, code, URLs, slugs).

| Scale | Size / Line Height | Weight | Usage |
| :--- | :--- | :--- | :--- |
| `display` | `30px / 36px` | `700` | Page titles (Dashboard, Domain hero) |
| `h1` | `24px / 32px` | `700` | Section & Task titles |
| `h2` | `20px / 28px` | `600` | Card group headers, Level headers |
| `h3` | `16px / 24px` | `600` | Card titles, Modal titles |
| `body` | `15px / 24px` | `400` | Instructions, content cards (`max-w-[68ch]`) |
| `body-sm` | `14px / 20px` | `400–500` | Table cells, form labels, secondary copy |
| `caption` | `12px / 16px` | `500` | Badges, timestamps, metadata |

## 3. Spacing, Radius, Elevation & Layout Grid

- **Spacing Scale** (`4px` base): `4, 8, 12, 16, 20, 24, 32, 40, 48, 64` px.
- **Border Radius**: `sm: 6px` (inputs, badges), `md: 8px` (buttons, alerts), `lg: 12px` (cards, panels), `xl: 16px` (modals), `full: 9999px` (pills, avatars).
- **Elevation**:
  - `level-0`: Flat border `1px solid #E2E8F0` (default cards & tables).
  - `level-1`: `0 1px 3px rgba(15,23,42,0.08)` (hoverable domain/task cards, sticky header).
  - `level-2`: `0 10px 25px -5px rgba(15,23,42,0.12)` (dropdowns, popovers, toasts).
  - `level-3`: `0 20px 40px -10px rgba(15,23,42,0.20)` (modals, drawers).
- **Breakpoints**: `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, `2xl: 1536px`.
- **Layout Grid**: Desktop `240px` fixed sidebar + fluid main container (`max-w-7xl` / `1280px`, `24px` gutters, 12-column CSS Grid).
- **Iconography**: `Lucide` (`16px` inline, `20px` nav/buttons, `24px` empty states) with `1.75px` stroke.
- **Motion**: `150ms cubic-bezier(0.2, 0, 0, 1)` for micro-interactions; `250ms` for drawers/modals; honors `prefers-reduced-motion: reduce`.
