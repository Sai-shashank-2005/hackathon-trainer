# DEVQUEST — Student Experience Design

Maps directly to [USER_FLOWS.md](../USER_FLOWS.md) and [DEVQUEST_ORIENTATION.md](../curriculum/DEVQUEST_ORIENTATION.md).

## 1. Student Navigation & Information Architecture

- **Desktop App Shell**: Left Navy sidebar (`240px`) + Top Utility Bar (`56px`: Search trigger, Unread Notification Bell, XP Pill, Avatar menu) + Main Content Area.
- **Primary Nav Items**: `Dashboard`, `Domains`, `Leaderboard`, `Competitions`, `Profile` (plus `Admin Control Center` link if user holds any staff role).

```mermaid
flowchart LR
    Auth["/login /register /invite"] --> Onboard["/onboarding (4 steps)"]
    Onboard --> Dash["/dashboard"]
    Dash --> Domains["/domains"]
    Domains --> DomainDetail["/domains/[slug]"]
    DomainDetail --> Card["Content Card Modal/Reader"]
    DomainDetail --> Task["/tasks/[taskId]"]
    Task --> Submit["Submission & Review Feedback"]
    Dash --> LB["/leaderboard"]
    Dash --> Comp["/competitions"]
    Dash --> Notif["/notifications"]
    Dash --> Profile["/profile"]
```

## 2. Screen-by-Screen Experience (A–K)

### A. Authentication (`/login`, `/register`, `/forgot-password`, `/invite`, `/account-status`)
- **Layout**: Centered split card (`max-w-md` form + concise DEVQUEST value summary on desktop).
- **Flows**: Email/password + GitHub OAuth; CSV-invited students land on `/invite` to set password/username; password recovery via Supabase reset email; `suspended`/`deactivated` accounts land on `/account-status` with clear status reason.
- **Error States**: Inline field validation, rate-limit banner (`429`), expired invite/reset link recovery CTA.

### B. Student Onboarding (`/onboarding`)
- **4-Step Stepper**: (1) Welcome -> (2) Platform Mechanics Tour (4 concise cards) -> (3) First Practice Task (*"Complete Your DEVQUEST Setup"*, 25 XP) -> (4) Optional Leaderboard/Domains CTA.
- **Guardrail**: Mandatory steps 1–3 block technical task submission until `profiles.onboarding_completed_at` is set; step 4 is skippable.

### C. Student Dashboard (`/dashboard`)
- **Top Summary Strip (3 cards)**: Total XP + Weekly XP, Active Streak + Weekly Rank, Tasks Completed.
- **Primary Focus Column (8 cols)**: **Continue Learning** hero card (active domain & next recommended unlocked task) + **Active Missions / In-Progress Tasks**.
- **Secondary Rail (4 cols)**: **Domain Progress** mini-bars, **Top 5 Leaderboard Preview**, **Recent Announcements**, and **Recent Achievements**.

### D. Domain Catalogue (`/domains`)
- **Dynamic Grid** (`domains` where `is_onboarding = false`):
  - `published` domains: Full color cover/icon, progress bar (`completed / total tasks`), Domain XP badge, `Enter Domain` CTA.
  - `coming_soon` domains: Muted warm-sand badge (`Coming Soon`), syllabus summary, non-clickable CTA.

### E. Domain Learning Experience (`/domains/[slug]`)
- **Domain Hero**: Title, description, overall completion %, Domain XP, and Manager/Mentor attribution.
- **Vertical Level Accordion / Stepper**:
  - Unlocked levels show **Content Cards** row (with `Read` checkmarks) followed by **Tasks** list (XP, difficulty, First Blood badge if unclaimed, status pill).
  - Locked levels show exact unlock requirement (`Complete Level N` or `Earn X Domain XP`).

### F. Content Card Interface (`/domains/[slug]/cards/[cardSlug]` or Drawer Reader)
- **Focused Reading Column (`max-w-[68ch]`)**: Header metadata (`card_type`, `estimated_minutes`), MDX body with copyable syntax-highlighted code blocks, embedded diagrams/images, **Common Mistakes** & **Best Practices** callouts, and **Additional Resources** links.
- **Footer Bar**: `Mark as Read` toggle (`POST /api/v1/content-cards/{cardId}/read`), `Previous Card` / `Next Card` / `Go to Related Task` navigation.

### G. Task Workspace (`/tasks/[taskId]`)
- **2-Column Split on Desktop**:
  - **Left (7 cols)**: Task header (XP, First Blood status/winner, difficulty, deadline), Objectives, Instructions, expandable Hints accordion, Resources list, and interactive **Subtask Checklist** (`step_completions` with optimistic toggle).
  - **Right (5 cols, sticky)**: **Submission & Status Panel** (submission format form, attempt history, evaluator feedback).

### H. Submission Experience (Inside `/tasks/[taskId]`)
- **Form**: Adapts dynamically to `tasks.submission_format` (`github_url` with live `https://github.com/` validation, `submission_text` markdown notes, optional signed file upload dropzone via `POST /api/v1/uploads/sign`).
- **States**: `Draft/Ready` -> `Submitting` (with `Idempotency-Key`) -> `Pending Review` (submit locked; shows submitted evidence) -> `Changes Requested / Rejected` (displays evaluator feedback + `Submit New Attempt` form) -> `Approved` (shows XP awarded & First Blood badge if won).

### I. Gamification (`/leaderboard`, `/competitions`, `/competitions/[slug]`)
- **Leaderboards**: Tabbed (`Global`, `Weekly` with countdown to Monday `00:00 UTC` reset, `By Domain` selector) + Cohort filter + pinned **"Your Rank"** row at top/bottom.
- **Competitions**: Cards with status (`Scheduled`, `Active`, `Ended`, `Results Published`), `Join Competition` CTA, linked tasks list, and live standings table.

### J. Communication (`/notifications` + Top Bar Bell Popover)
- **Bell Popover**: Latest 8 notifications, unread badge count, `Mark all read`.
- **Full Page**: Filter (`All`, `Unread`), Announcements banner section, deep links to reviewed tasks/domains.

### K. Student Profile (`/profile`)
- **Tabs**: `Overview & Domain Progress`, `Achievements` (unlocked + locked criteria), `XP Ledger` (paginated transaction log), `Account & Notification Preferences`.
