# DEVQUEST — Admin Control Center & RBAC Architecture

The Admin Control Center (`/admin/*`) is a first-class product module protected by server-side role verification and PostgreSQL RLS.

## 1. Granular Role & Permission Model

### Role Evaluation & Refinement
A single flat `admin` boolean fails the principle of least privilege (a Domain Manager for `github` must not edit `app-security` or alter platform roles). DEVQUEST uses **additive RBAC** (`user_roles`) plus **resource-scoped grants** (`domain_managers`):

| Role (`app_role`) | Scope | Core Capabilities | Explicit Restrictions |
| :--- | :--- | :--- | :--- |
| `student` | Self | Learn, submit tasks, join competitions, view leaderboards, manage own profile | No access to `/admin/*` or other students' private data |
| `evaluator` | Assigned / Review Queue | View pending submissions, inspect evidence, approve/reject with feedback, view review history | Cannot create/edit domains, tasks, XP rules, users, or competitions |
| `domain_manager` | Assigned `domain_id`s (`domain_managers`) | Manage levels, content cards, tasks, steps, prerequisites, resources, and review submissions **within assigned domains** | Cannot access unassigned domains, global student CRUD, cohorts, or platform settings |
| `event_manager` | Competitions & Announcements | Create/schedule/publish competitions, link competition tasks, publish results, send competition announcements | Cannot edit domain curriculum, approve regular tasks (unless also `evaluator`), or manage roles |
| `training_admin` | Program-wide | Student CRUD, CSV bulk import, account activate/suspend, cohorts, all domains/content/tasks, gamification rules, announcements, view audit logs | Cannot assign/revoke `super_admin` or modify system-level security/feature flags |
| `super_admin` | Platform-wide | Unrestricted platform operations, role grants (`user_roles`), domain manager assignments, audit log exports, system config | All privileged actions are immutably logged in `admin_audit_logs` |

## 2. Admin Control Center Modules (`/admin/*`)

### A. Admin Overview (`/admin`)
- KPIs: Total registered students, 7-day active students, pending submission queue count, tasks completed (24h/7d), XP awarded, active competitions.
- Charts/Feeds: Domain engagement breakdown, XP distribution, recent audit/review activity.

### B. Student & Cohort Management (`/admin/students`, `/admin/cohorts`)
- Create individual student accounts or bulk import via validated CSV (`POST /api/v1/admin/students/import` — validates headers, emails, cohort slugs; creates invited accounts idempotently; returns row-level error report).
- Activate, suspend, or deactivate accounts (`PATCH /api/v1/admin/students/{id}/status`).
- Manage cohorts/batches (`cohorts`, `cohort_members`) and inspect individual student progress, XP ledger, and achievements.

### C. Domain & Level Management (`/admin/domains`)
- Create, edit, publish (`draft` -> `published` / `coming_soon` -> `archived`) domains; upload cover images to MinIO/S3 object storage (`domain-assets` bucket).
- Assign/remove `domain_manager` users per domain.
- Manage ordered levels and unlocking rules (`always_open`, `previous_level_completed`, `min_xp`).

### D. Content Card Management (`/admin/domains/[id]/content`)
- Author rich Markdown/MDX content cards (`explanation`, `tutorial`, `reference`, `video`, `code_example`), attach code snippets and media, preview rendered card, and publish/archive independently of tasks.

### E. Task & Mission Builder (`/admin/tasks`)
- Configure title, task type (`reading`, `quiz`, `github_task`, `code_challenge`, `project`, `interactive_game`, `timed_challenge`), objectives, instructions, hints, ordered subtasks (`task_steps`), resources (`task_resources`), prerequisites (`task_prerequisites` with cycle detection), submission format, evaluation mode, XP reward, First Blood eligibility, and availability/deadline window.
- **Published Task Versioning**: Saving substantive changes to a `published` task creates a new immutable `task_versions` row and updates `tasks.current_version_id`. Existing student submissions remain bound to their `task_version_id`.

### F. Submission Review Queue (`/admin/submissions`)
- Filterable queue (`pending`, `under_review`, `approved`, `rejected`) by domain, task, or cohort.
- Side-by-side view: student evidence (GitHub link, text, signed Storage attachment URLs) + task rubric/version criteria.
- Atomic Approve / Reject action (`POST /api/v1/submissions/{id}/review`) with mandatory feedback on rejection; prevents duplicate approvals and awards XP + First Blood atomically.

### G. Gamification Management (`/admin/gamification`)
- Manage `achievements` (criteria, icon, bonus XP), review `xp_ledger` audit trail, inspect First Blood winners (`challenge_winners`), and issue audited manual XP adjustments (`admin_adjustment` with mandatory reason).

### H. Competition Management (`/admin/competitions`)
- Create, schedule (`starts_at`, `ends_at`), link tasks (`competition_tasks`), define rules/rewards, monitor live participants, and publish final results.

### I. Communication (`/admin/announcements`)
- Create targeted announcements (`all`, `cohort`, or `user`), trigger event notifications, and inspect delivery/read metrics.

### J. Platform Administration (`/admin/settings`, `/admin/audit-logs`)
- Manage `user_roles` (`super_admin` only for `super_admin`/`training_admin` grants), inspect immutable `admin_audit_logs`, and manage platform configuration.
