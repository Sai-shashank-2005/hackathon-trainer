# DEVQUEST — Interaction Specification

## 1. Interactive State Matrix (Global Standards)

| State | Visual & Behavioral Rule |
| :--- | :--- |
| **Hover** | Subtle background tint (`#F1F5F9` on ghost/rows) or `level-1` shadow lift on interactive cards (`150ms` transition) |
| **Focus (`:focus-visible`)** | Crisp `2px solid #1C294B` outline with `2px` white offset (high contrast on all backgrounds) |
| **Active / Pressed** | `scale(0.99)` on buttons; darkened background tint |
| **Disabled** | `opacity-50`, `cursor-not-allowed`, `aria-disabled="true"` (with tooltip/caption explaining why when locked) |
| **Loading** | Inline spinner inside button (keeping label readable) or layout-matched skeleton; disables duplicate submit |
| **Success** | Inline status pill transition + non-blocking Toast (`aria-live="polite"`) |
| **Error** | Red border (`#B91C1C`) + inline field message + focus moved to first error or summary alert |

## 2. Feature Interaction Flows

### Navigation & Domain Selection
- Sidebar active item highlighted with `#1C294B` pill + `#F58C2C` left indicator bar.
- Clicking a `coming_soon` domain card does **not** navigate; shows syllabus summary tooltip/drawer if available.

### Level Unlocking & Subtask Progression
- **Level Unlock**: Newly unlocked level smoothly expands (`250ms` height/opacity transition) and displays an `"Unlocked"` badge.
- **Subtask Checklist (`step_completions`)**: Optimistic toggle on click (`POST /api/v1/tasks/{taskId}/steps/{stepId}/toggle`), immediately updating the task's `"X of Y steps completed"` bar; rolls back with error toast if the request fails.

### Task Submission, XP, First Blood & Achievements
- **Submission**: Submitting attaches a generated `Idempotency-Key` UUID, locks the submit button (`Submitting...`), and transitions the right panel to `Pending Review` (or `Approved` immediately for auto-evaluated tasks).
- **XP & First Blood Awarding**: On approval (auto or via Realtime notification for manual review), the top-bar XP pill pulses subtly and increments (`tabular-nums`), accompanied by a concise Toast (`+75 XP awarded` or `+100 XP · First Blood Claimed!`).
- **Achievement Unlock**: Displays a single restrained banner/toast with the badge icon and bonus XP (queued sequentially so multiple awards never overlap).

### Notifications & Competitions
- **Notifications**: Realtime insert increments the bell badge immediately; clicking a notification marks it read optimistically and navigates to `action_url`.
- **Competitions**: Clicking `Join Competition` disables button -> confirms enrollment -> reveals competition task links.

### Admin Publication & Confirmation Dialogs
- **Confirmation Dialogs Required For**:
  - Publishing a new `task_version` for an already-published task (explains versioning impact).
  - Approving a submission eligible for **First Blood** (confirms permanent winner allocation).
  - Suspending/deactivating a student account or changing `user_roles`.
  - Issuing manual XP adjustments or publishing platform-wide announcements.
