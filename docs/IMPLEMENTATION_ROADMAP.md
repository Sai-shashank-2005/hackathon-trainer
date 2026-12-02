# DEVQUEST — Implementation Roadmap

> **Note**: Implementation begins only after architecture approval.

## Phase A: Foundation, Auth & Database Core (Week 1)
- Scaffold Next.js App Router (TypeScript strict, Tailwind CSS), `@supabase/ssr`, Zod, Vitest, and Playwright.
- Create Supabase migrations for enums, `profiles`, `user_roles`, `cohorts`, `cohort_members`, `admin_audit_logs`, RLS helpers (`is_active_user`, `has_role`, `manages_domain`), and auth signup triggers.
- Implement `/login`, `/register`, `/api/v1/me`, and middleware account-status enforcement.
- Write Vitest + RLS integration tests for auth and role boundaries.

## Phase B: Dynamic Curriculum & GitHub Domain Seed (Week 2)
- Migrate `domains`, `domain_managers`, `levels`, `content_cards`, `user_content_card_reads`, `tasks`, `task_versions`, `task_steps`, `task_prerequisites`, and `task_resources`.
- Seed the 8 planned domains (`github` as `published`, 7 as `coming_soon`) with full GitHub levels, content cards, tasks, steps, prerequisites, and resources.
- Build Student Domain Catalogue (`/domains`), Domain Detail (`/domains/[slug]`), and Task Workspace (`/tasks/[taskId]`).

## Phase C: Submissions, Evaluation & Gamification Engine (Week 3)
- Migrate `user_task_progress`, `step_completions`, `submissions`, `submission_reviews`, `xp_ledger`, `challenge_winners`, `user_stats`, `user_domain_stats`, `achievements`, `user_achievements`.
- Implement `evaluate_submission()` PostgreSQL RPC with atomic First Blood + idempotent XP + streak updates.
- Implement `/api/v1/tasks/{taskId}/submissions`, `/api/v1/uploads/sign`, and `/leaderboard` (Global, Weekly, Domain).
- Run concurrency tests (200 simultaneous First Blood submissions) and Playwright E2E submission flow.

## Phase D: Admin Control Center & Competitions (Week 4)
- Build `/admin` Overview, Student & CSV Import, Cohort Management, Domain/Level/Content/Task Builder (with versioning), Submission Review Queue, and Gamification Audit.
- Migrate and implement `competitions`, `competition_tasks`, `competition_participants`, and `/competitions` UI.

## Phase E: Notifications, Edge Cron & Production Readiness (Week 5)
- Migrate `announcements`, `notifications`, `notification_preferences`; wire selective `LISTEN/NOTIFY` SSE and preference-aware fan-out.
- Deploy `node-cron` background worker jobs (weekly XP reset Monday 00:00 IST, competition ending-soon alerts).
- Execute full pre-production security audit, load testing (100–200 concurrent users), OpenAPI contract validation, and accessibility (WCAG 2.2 AA) review.
