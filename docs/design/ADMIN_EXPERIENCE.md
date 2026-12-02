# DEVQUEST — Admin Control Center Design

Designed for **100+ students** with role-scoped navigation ([ADMIN_ARCHITECTURE.md](../ADMIN_ARCHITECTURE.md)). Unauthorized routes/controls are never rendered in the sidebar and always enforced server-side.

## 1. Admin Shell & RBAC Navigation Visibility

| Nav Section | Visible To Roles |
| :--- | :--- |
| `Overview` (`/admin`) | `training_admin`, `super_admin` |
| `Submission Queue` (`/admin/submissions`) | `evaluator`, `domain_manager` (scoped), `training_admin`, `super_admin` |
| `Students & Cohorts` (`/admin/students`, `/admin/cohorts`) | `training_admin`, `super_admin` |
| `Domains & Content` (`/admin/domains`) | `domain_manager` (assigned domains only), `training_admin`, `super_admin` |
| `Competitions` (`/admin/competitions`) | `event_manager`, `training_admin`, `super_admin` |
| `Gamification` (`/admin/gamification`) | `training_admin`, `super_admin` |
| `Announcements` (`/admin/announcements`) | `event_manager`, `training_admin`, `super_admin` |
| `Roles & Audit Logs` (`/admin/settings`, `/admin/audit-logs`) | `training_admin` (read audit), `super_admin` (full) |

## 2. Admin Control Center Screens (A–J)

### A. Admin Overview (`/admin`)
- **4 KPI Cards**: Registered Students, 7-Day Active Students, **Pending Submissions** (direct jump link), Total XP Awarded.
- **2-Column Analytics**: Domain Completion & Engagement chart + Recent Admin/Review Activity feed.

### B. Student & Cohort Management (`/admin/students`, `/admin/cohorts`)
- **Data Table**: Search by name/email/username, filter by `status` (`active`, `invited`, `suspended`, `deactivated`) and `cohort_id`, sort by XP or join date.
- **Row Drawer**: Inspect student progress per domain, XP ledger, achievements, and one-click status change (with mandatory audit reason).
- **Bulk CSV Import Modal**: Upload/paste CSV -> dry-run preview table -> submit -> row-level success/error summary.

### C. Domain & Level Management (`/admin/domains`, `/admin/domains/[id]`)
- **Domain Table/Cards**: Status pill (`draft`, `published`, `coming_soon`, `archived`), assigned `domain_managers`, level/task counts.
- **Domain Editor**: Metadata, cover image upload (`domain-assets`), publication toggle, manager assignment.
- **Level Builder**: Reorderable levels with `unlock_rule` (`always_open`, `previous_level_completed`, `min_xp`) and `min_domain_xp`.

### D. Content Management (`/admin/domains/[id]/content`)
- **Split Authoring View**: Left metadata & resources form + MDX editor; Right live **Student Card Preview** tab; explicit `Save Draft` vs `Publish` / `Archive` actions.

### E. Task & Mission Builder (`/admin/tasks`, `/admin/tasks/[id]`)
- **Structured Stepper / Tabs**:
  1. **Basics**: `task_type`, `difficulty`, `xp_reward`, `is_first_blood_eligible`, `first_blood_bonus_xp`, `available_from`/`deadline_at`.
  2. **Instructions & Subtasks**: Objectives, instructions MDX, hints, dynamic ordered `task_steps` builder, `task_resources`.
  3. **Verification & Prerequisites**: `submission_format`, `evaluation_mode`, `task_prerequisites` selector (with cycle warning).
  4. **Versions & Publish**: Shows `current_version_id`; editing a published task explicitly notifies *"Saving creates Version N+1 without affecting prior student submissions"*.

### F. Submission Review Queue (`/admin/submissions`)
- **High-Throughput Split Queue**:
  - **Left Pane**: Filterable list (`status`, `domain_id`, `task_id`, `cohort_id`) with submission age and First Blood eligibility indicator.
  - **Right Pane (Review Workspace)**: Student info, submitted `github_url` (external link button), `submission_text`, signed attachment previews, pinned **Task Rubric Checklist**, Feedback Markdown box, and atomic **Approve** / **Request Changes** / **Reject** buttons (with confirmation dialog on Approve if First Blood will be awarded).

### G. Gamification Administration (`/admin/gamification`)
- **Tabs**: `XP Ledger Audit` (filter by user/event type), `First Blood Winners`, `Achievements CRUD`, `Manual XP Adjustment` modal (requires `Idempotency-Key` and mandatory reason).

### H. Competitions (`/admin/competitions`)
- Create/edit competition schedule, rules MDX, linked `competition_tasks` with multipliers, live participant standings, and `Publish Results` action.

### I. Communication (`/admin/announcements`)
- Composer with `target_type` (`all`, `cohort`, `user`), `priority` (`normal`, `important`, `urgent`), live recipient count preview, and sent history.

### J. Settings & Audit Logs (`/admin/settings`, `/admin/audit-logs`)
- Role assignment matrix (`super_admin` guard on privileged roles) and filterable immutable `admin_audit_logs` table with JSON diff drawer (`before_state` vs `after_state`).
