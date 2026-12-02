# DEVQUEST — Executable Implementation Backlog

Converts [IMPLEMENTATION_ROADMAP.md](../IMPLEMENTATION_ROADMAP.md) into small, verifiable milestones.

---

## Milestone M0: Project Scaffold, CI/CD & Design System Foundation
- **Objective**: Establish Next.js App Router, strict TypeScript, Tailwind design tokens, Vitest/Playwright, and GitHub Actions CI before any feature work.
- **Dependencies**: Approved Phase 2–5 docs.
- **Sequential Tasks**:
  1. `M0.1`: Initialize `package.json` (Next.js, React 19, TS `strict: true`, Tailwind, Zod, Vitest, Playwright; M0 baseline completed on `main`).
  2. `M0.2`: Configure `.github/workflows/ci.yml` (lint, typecheck, OpenAPI check, test, build) & branch protection.
- **Parallelizable Tasks** (after `M0.1`):
  - `M0.3`: Implement `src/lib/design-tokens.css` & core `src/components/ui/*` primitives (`Button`, `Input`, `Modal`, `Badge`, `DataTable`, `ProgressBar`, `Toast`).
  - `M0.4`: Implement `src/lib/api/` envelopes, `AppError`, rate limiter, and structured logger.
- **Security & Tests**: Zero secrets in client bundle; Vitest unit tests for UI primitives & error mapper; `next build` passes.
- **Acceptance Criteria**: Empty app builds, passes all CI gates, and renders Design System primitives cleanly.

---

## Milestone M1: Identity, Auth, RBAC & Database Core
- **Objective**: Stand up self-hosted PostgreSQL 17 schema core (`auth.*`, `app.*`, `public.*`), `app_migrator`/`auth_service`/`app_user` roles, transaction-scoped `SET LOCAL` RLS helpers, Better Auth flows, and `/api/v1/me`.
- **Dependencies**: `M0`.
- **P1 Completed (Self-Hosted PostgreSQL Foundation & M1 Backend Port)**:
  - Docker Compose (`postgres:17-alpine`, `devquest_dev`, `devquest_test`) + `db/init/01-init-databases-and-roles.sql`.
  - `node-pg-migrate` SQL migrations (`1733140001000`–`1733140003000`): `app.current_user_id()`, `app.is_active_user()`, `app.has_role()`, `auth.users`, `profiles`, `user_roles`, `cohorts`, `cohort_members`, `notification_preferences`, `admin_audit_logs`, `provision_new_user()`, `record_audit_log()`.
  - `src/lib/db/` (`getDbPool`, `withUserContext`, `withEmptyContext`, `checkDbHealth`) and `src/modules/iam/` (`requireActiveUser`, `requireRole`, `getMeContext`, `updateMyProfile`, `updateMyNotificationPreferences`).
  - `tests/unit/iam.test.ts` and `tests/integration/p1-postgres-rls.test.ts` passing against `devquest_test`.
- **P2 Remaining**:
  - `M1.2` (Auth & Routes): `better-auth` (`auth.sessions`, `auth.accounts`, `auth.verifications`, `provision_new_user` hook), `GET/PATCH /api/v1/me`, `PATCH /api/v1/me/notification-preferences`, Next.js auth middleware.
  - `M1.3` (Frontend): `/login`, `/register`, `/invite`, `/forgot-password`, `/account-status`, and `AppShell` (role-aware sidebar).
- **Acceptance Criteria**: Users authenticate via Email/GitHub OAuth, suspended users are blocked, and RBAC guards pass 100%.

---

## Milestone M2: Dynamic Curriculum, Orientation & GitHub Seed
- **Objective**: Implement `domains -> levels -> content_cards / tasks -> task_steps` and seed Orientation + 8 domains (`github` published).
- **Dependencies**: `M1`.
- **Sequential**: `M2.1` SQL migrations (`domains`, `domain_managers`, `levels`, `content_cards`, `user_content_card_reads`, `tasks`, `task_versions`, `task_steps`, `task_prerequisites` DAG trigger, `task_resources`) + `db/seed.sql`.
- **Parallelizable**:
  - `M2.2` (Backend): `domains`, `content`, `tasks`, `progress` modules + `/api/v1/domains*`, `/content-cards/*/read`, `/tasks/*`.
  - `M2.3` (Frontend): `/onboarding` (4-step tour + Practice Task), `/domains`, `/domains/[slug]`, Content Card Reader, `/tasks/[taskId]` workspace.
- **Security & Tests**: Domain/level unlock & prerequisite tests; `coming_soon` domains reject entry; Playwright onboarding & card-read E2E.
- **Acceptance Criteria**: Student completes Orientation (`25 XP`) -> browses `/domains/github` -> reads cards -> toggles subtasks.

---

## Milestone M3: Submissions, Evaluation & Gamification Engine
- **Objective**: Implement evidence submission, signed uploads, atomic `evaluate_submission()`, First Blood, XP ledger, and Leaderboards.
- **Dependencies**: `M2`.
- **Sequential**: `M3.1` SQL migrations (`user_task_progress`, `step_completions`, `submissions`, `submission_reviews`, `xp_ledger`, `challenge_winners`, `user_stats`, `user_domain_stats`, `achievements`, `user_achievements`, `evaluate_submission()` RPC).
- **Parallelizable**:
  - `M3.2` (Backend): `submissions` & `gamification` modules + `/tasks/{id}/submissions`, `/uploads/sign`, `/leaderboards/*`, `/me/xp-ledger`, `/achievements`.
  - `M3.3` (Frontend): `SubmissionForm`, `/dashboard`, `/leaderboard` (Global/Weekly/Domain), `/profile` (XP & Achievements).
- **Security & Tests**: First Blood **200-concurrent-request** test (exact 1 winner), idempotency key replay test, RLS denial on direct `xp_ledger` writes, SSRF URL rejection, signed upload MIME/size tests.
- **Acceptance Criteria**: End-to-end submission -> approval -> atomic XP + First Blood -> leaderboard update passes all tests.

---

## Milestone M4: Admin Control Center & Competitions
- **Objective**: Deliver full operational Admin Control Center (`/admin/*`) and Competitions module.
- **Dependencies**: `M3`.
- **Sequential**: `M4.1` SQL migrations (`competitions`, `competition_tasks`, `competition_participants`).
- **Parallelizable**:
  - `M4.2` (Backend): Admin student CRUD + CSV import, domain/level/content/task builder (versioned publish), submission review queue, gamification audit, competitions APIs.
  - `M4.3` (Frontend): `/admin` Overview, `/admin/students`, `/admin/domains`, `/admin/tasks`, `/admin/submissions` split queue, `/admin/gamification`, `/admin/competitions`, `/competitions`.
- **Security & Tests**: `domain_manager` cross-domain `403` tests; `evaluator` privilege boundary tests; CSV import 250-row test; `admin_audit_logs` verification.
- **Acceptance Criteria**: Admins onboard 100+ students via CSV, author/version tasks, review GitHub submissions, and run competitions without code edits.

---

## Milestone M5: Notifications, Edge Cron & Production Readiness
- **Objective**: Event-driven notifications, `LISTEN/NOTIFY` SSE bell, `node-cron` background worker, load testing, and launch sign-off.
- **Dependencies**: `M4`.
- **Sequential**: `M5.1` SQL migrations (`announcements`, `notifications`, `notification_preferences`) + `node-cron` jobs (`weekly-xp-reset` Monday 00:00 IST, `competition-ending-soon`).
- **Parallelizable**:
  - `M5.2` (Backend/UI): `notifications` module, `/notifications`, `NotificationBell` Realtime subscription, `/admin/announcements`.
  - `M5.3` (QA/Perf): Full Playwright E2E + `@axe-core/playwright` a11y audit + pre-prod load test suite.
- **Acceptance Criteria**: All Phase 5 Quality Gates green; Staging UAT & security review signed off; Production deployment approved.
