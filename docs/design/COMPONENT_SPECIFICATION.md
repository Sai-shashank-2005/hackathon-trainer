# DEVQUEST — Component Specification

All components live under `src/components/ui/` (primitives) and `src/components/domain/` (DEVQUEST-specific), built with Tailwind CSS and accessible HTML/ARIA.

## 1. Core UI Primitives

| Component | Variants & Props | Usage Rules |
| :--- | :--- | :--- |
| **Button** | `variant`: `primary` (`#C85A00` / `#FFFFFF`), `navy` (`#1C294B` / `#FFFFFF`), `secondary` (outline), `ghost`, `danger` · `size`: `sm`, `md`, `lg` · `loading` | One `primary` button per screen section; `loading` preserves width and disables clicks |
| **Input / Textarea** | `label`, `hint`, `error`, `prefixIcon`, `monospace` | Always pair with visible `<label>` and `aria-describedby` for hints/errors |
| **Select / Combobox** | `options`, `searchable`, `error` | Use native/accessible listbox with keyboard arrow + Escape support |
| **Modal / Dialog** | `size`: `sm`, `md`, `lg` · `destructive` | Traps focus, closes on `Escape` (unless `loading`), restores trigger focus on close |
| **Dropdown Menu** | `align`, `items` (with icons & shortcuts) | Use for row actions (`...`) and profile menu; keyboard navigable |
| **Tabs** | `variant`: `underline`, `pill` | Use for Leaderboard modes, Profile sections, and Task Builder steps |
| **Badge** | `variant`: `neutral`, `success`, `warning`, `danger`, `info`, `first-blood` (`#1C294B` on `#F58C2C`) | Concise 1–3 word status labels; never rely on color alone (include icon/text) |
| **Card** | `elevation`: `flat`, `interactive` · `padding`: `sm`, `md`, `lg` | Consistent `12px` radius and `1px solid #E2E8F0` border |
| **Table (`DataTable`)** | `columns`, `sortable`, `pagination`, `emptyState` | Sticky header on scroll; horizontal scroll or card-row fallback on mobile |
| **ProgressBar** | `value`, `max`, `label`, `showPercentage` | Uses `role="progressbar"` with `aria-valuenow/min/max`; `#F58C2C` fill on `#E2E8F0` track |
| **Toast** | `variant`: `success`, `info`, `warning`, `error` | Auto-dismisses non-error toasts in `4s`; `aria-live="polite"` |
| **EmptyState** | `icon`, `title`, `description`, `action` | Always provide a constructive next step CTA |
| **LoadingState** | `SkeletonCard`, `SkeletonTable`, `InlineSpinner` | Match final layout geometry to prevent CLS (Cumulative Layout Shift) |
| **ErrorState** | `title`, `message`, `retryAction` | Clear recovery action without exposing stack traces |

## 2. DEVQUEST Domain Components

| Component | Purpose & Composition | Key Rules |
| :--- | :--- | :--- |
| **XPIndicator** | Displays `total_xp` / `weekly_xp` / `+50 XP` reward pills | Uses `JetBrains Mono` + `tabular-nums`; includes screen-reader label |
| **DomainCard** | Renders `published` or `coming_soon` domain in `/domains` | Driven purely by DB `domains` record; `coming_soon` disables entry CTA |
| **ContentCard** | Instructional card preview row & full MDX reader view | Shows `card_type`, `estimated_minutes`, `Read` badge, copyable code blocks |
| **TaskCard** | Task summary row inside Level accordion | Shows `task_type` icon, `XPIndicator`, `First Blood` badge (if eligible & unclaimed), status pill |
| **AchievementCard** | Badge icon, title, criteria, `Unlocked` date or locked progress | Muted grayscale when locked; crisp `#1C294B`/`#F58C2C` border when unlocked |
| **Sidebar / TopNav** | Role-aware persistent navigation shell | Student nav vs. Admin nav; collapses to drawer/bottom bar on `< md` |
