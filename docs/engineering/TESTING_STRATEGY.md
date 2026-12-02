# DEVQUEST — Testing Strategy

## 1. Minimal, Maintainable Test Stack

| Layer | Recommended Tooling | Scope |
| :--- | :--- | :--- |
| **Unit & Component** | **Vitest** + **React Testing Library** | Pure domain services (`src/modules/*`), Zod schemas, unlock/XP calculators, UI primitives |
| **API & Integration** | **Vitest** (against local Supabase Postgres) | `/api/v1` Route Handlers, idempotency, rate limits, `evaluate_submission()` ACID transactions |
| **Database & RLS** | **Vitest / `psql` pgTAP-style SQL assertions** (design only) | Positive & negative RLS matrix tests per role (`student`, `evaluator`, `domain_manager`, `training_admin`, `super_admin`) |
| **E2E & Accessibility** | **Playwright** + **`@axe-core/playwright`** | Critical student & admin journeys + automated WCAG 2.2 AA scans |
| **Security & Load** | **Vitest concurrency tests** + **Node/`k6` load script** | First Blood race conditions, RBAC boundary bypasses, SSRF/upload rejection |

## 2. Critical DEVQUEST Test Scenarios

| Scenario | Test Type | Key Assertions |
| :--- | :--- | :--- |
| **1. Student Onboarding** | E2E + API | New student cannot submit technical domain task until Orientation practice task (`25 XP`) sets `onboarding_completed_at` |
| **2. Domain & Level Navigation** | Integration + E2E | `coming_soon` domains block entry; `previous_level_completed` & `min_xp` lock/unlock accurately |
| **3. Task Completion & Steps** | Component + API | Subtask toggles persist optimistically and survive reload; missing required steps handled properly |
| **4. Evidence Submission** | API + Security | `Idempotency-Key` replay returns original result; duplicate pending/approved submission returns `409`; past deadline returns `422`; non-GitHub/SSRF URLs rejected |
| **5. Evaluator Approval & Rejection** | Integration + E2E | Evaluator approves/rejects in `/admin/submissions`; rejection requires feedback and allows resubmission |
| **6. XP Ledger Integrity** | DB / RLS + API | Student `INSERT/UPDATE/DELETE` on `xp_ledger` or `user_stats` denied by RLS; duplicate `idempotency_key` ignored |
| **7. First Blood Concurrency** | Concurrency Integration | 50–200 parallel `evaluate_submission()` calls on one eligible task produce **exactly 1** `challenge_winners` row and **exactly 1** `first_blood_bonus` ledger entry |
| **8. Leaderboard Calculations** | Integration | Global, Weekly, and Domain leaderboards rank accurately from `user_stats`/`user_domain_stats`; suspended users excluded |
| **9. Admin Authorization** | API + RLS | `student` & `evaluator` receive `403` on `/api/v1/admin/students`, `/roles`, and `/gamification/xp-adjustments` |
| **10. Domain Manager Boundaries** | API + RLS | `domain_manager` can edit assigned domain's levels/cards/tasks, and receives `403` on unassigned domains |
| **11. Notification Delivery** | Integration + E2E | Task publish & review decision insert `notifications` respecting `notification_preferences`; unread count updates |
| **12. Competition Enrollment** | API + E2E | Student joins active competition once (`409` on duplicate); competition-linked task approval updates `competition_participants.score` |

## 3. Acceptance & Coverage Targets

- **Critical Modules (`iam`, `submissions`, `gamification`, `tasks`)**: `>= 85%` line/branch coverage on business logic.
- **E2E Suite**: 100% pass on 5 core journeys (Onboarding, Task Submit, Evaluator Approve + XP, Admin Domain/Task Publish, Competition Join).
- **Accessibility**: 0 critical/serious `axe-core` violations across Student Dashboard, Task Workspace, Leaderboard, and Admin Queue.
