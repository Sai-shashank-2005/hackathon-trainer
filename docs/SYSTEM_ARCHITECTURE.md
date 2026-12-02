# DEVQUEST — System Architecture

## 1. Architectural Style: Modular Monolith

DEVQUEST uses a **modular monolith** built on **Next.js (App Router, TypeScript strict)** and **Self-Hosted PostgreSQL 17** (with Better Auth, PostgreSQL RLS via `SET LOCAL app.current_user_id`, MinIO/S3 object storage, PostgreSQL `LISTEN/NOTIFY` SSE, and a `node-cron` worker). See [SELF_HOSTED_DATABASE_ARCHITECTURE.md](./architecture/SELF_HOSTED_DATABASE_ARCHITECTURE.md) and [MIGRATION_PLAN.md](./architecture/MIGRATION_PLAN.md).

**Explicitly excluded** for 100–200 students: microservices, Kafka, Redis, Kubernetes.

```mermaid
flowchart TB
    Client["Browser / React Client Islands"] -->|HTTPS + HttpOnly Cookie| Next["Next.js App Router (RSC + /api/v1 + SSE)"]
    Next -->|"Better Auth + pg.Pool (app_user + SET LOCAL)"| DB["Self-Hosted PostgreSQL 17 + RLS + RPCs"]
    Client -->|"Presigned S3 URLs"| S3["MinIO / S3 Storage"]
    Cron["Node Cron Worker"] --> DB
```

## 2. Repository & Stack Compatibility

Validated against the initialized repository ([AGENTS.md](../AGENTS.md)):
- **Runtime**: Node.js `v24.22.3`, `npm`, TypeScript `strict: true`.
- **Frontend**: Next.js App Router, React 19, Tailwind CSS.
- **Data/Auth**: `pg` (`node-postgres`), `node-pg-migrate`, `better-auth`, `@aws-sdk/client-s3`, PostgreSQL RLS on every table.
- **Testing**: Vitest (unit/integration) + Playwright (E2E).

## 3. Module Boundaries (`src/modules/*`)

| Module | Responsibilities | Owned Tables | Key Interactions |
| :--- | :--- | :--- | :--- |
| **1. Identity & Access (IAM)** | Auth session resolution, `getUser()`, role/domain-manager checks, account status gates | `profiles`, `user_roles`, `domain_managers` | Used by all modules at entry boundaries |
| **2. Student Management** | Student onboarding, CSV bulk import, status transitions (`active`/`suspended`/`deactivated`) | `profiles` (student fields) | Calls IAM, Cohort, Audit |
| **3. Cohort Management** | Cohort CRUD, batch membership assignment | `cohorts`, `cohort_members` | Used by Student, Announcements, Analytics |
| **4. Domain Management** | Dynamic domain & level CRUD, publication states, level unlock rules | `domains`, `levels`, `domain_managers` | Referenced by Content, Task, Gamification |
| **5. Content Management** | Content card authoring, MDX/media references, read tracking | `content_cards`, `user_content_card_reads` | Reads Domain/Level ownership |
| **6. Task Management** | Task CRUD, immutable `task_versions`, `task_steps`, `task_prerequisites` DAG, `task_resources` | `tasks`, `task_versions`, `task_steps`, `task_prerequisites`, `task_resources` | Emits task-published events to Notifications |
| **7. Progress Tracking** | Task state (`not_started`..`completed`), subtask checklist (`step_completions`), unlock evaluation | `user_task_progress`, `step_completions` | Reads Task prerequisites; updated by Submission |
| **8. Submission & Evaluation** | Evidence validation, duplicate/deadline checks, auto-grading, manual review queue | `submissions`, `submission_reviews` | Calls Gamification RPC + Progress + Notifications |
| **9. Gamification** | Immutable XP ledger, atomic First Blood allocation, `user_stats` / `user_domain_stats`, achievements | `xp_ledger`, `challenge_winners`, `user_stats`, `user_domain_stats`, `achievements`, `user_achievements` | Invoked inside evaluation DB transactions |
| **10. Competitions** | Competition lifecycle, task linking, participant enrollment & scoring | `competitions`, `competition_tasks`, `competition_participants` | Reads Submissions; awards competition XP via Gamification |
| **11. Notifications** | Targeted announcements, event-driven notification fan-out, read state, preferences | `announcements`, `notifications`, `notification_preferences` | Streamed via `LISTEN/NOTIFY` SSE |
| **12. Administration** | Role grants, audit log persistence, platform config | `admin_audit_logs` | Invoked by all privileged admin mutations |
| **13. Analytics** | Aggregated KPIs, domain engagement, XP distribution, review throughput | Read-only views / SQL aggregations | Reads across Student, Task, Submission, Gamification |

### Dependency & Transaction Rules
- **No cross-module direct table writes**: Module A never mutates Module B's tables directly; it calls Module B's service interface or a shared PostgreSQL transactional RPC.
- **Transaction Boundaries**:
  - *Single-table student actions* (mark card read, toggle subtask, update profile): Direct Supabase client with RLS.
  - *Multi-table invariants* (approve submission + mark progress completed + award XP + claim First Blood + update `user_stats` + unlock achievement + insert notification): Executed in **one PostgreSQL `BEGIN ... COMMIT` transaction** via `SECURITY DEFINER` RPC (`evaluate_submission(...)`).
- **Error Handling**: Domain services throw typed `AppError` codes (`UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `CONFLICT`, `RATE_LIMITED`, `NOT_FOUND`, `UNPROCESSABLE_ENTITY`) mapped uniformly to HTTP status codes by `/api/v1` handlers.

## 4. Performance, Scalability & Load Testing (100–200 Students)

- **Connection Management**: Use `pg.Pool` (`max: 20` connections) in Next.js with short transaction-scoped `SET LOCAL app.current_user_id` blocks; avoid long-lived transactions outside short RPCs.
- **Leaderboard Efficiency**: Read from `user_stats` (`total_xp`, `weekly_xp`) and `user_domain_stats` (`domain_xp`) indexed projections rather than scanning `xp_ledger` on every request.
- **Pagination**: Cursor or keyset/offset pagination (`limit <= 50`) on domains, tasks, submissions, notifications, and audit logs.
- **Selective Realtime (SSE)**: Stream `GET /api/v1/notifications/stream` backed by PostgreSQL `LISTEN/NOTIFY` scoped per authenticated `user_id`; never broadcast global `xp_ledger` or `submissions` streams.
- **Pre-Production Load Tests**:
  1. 200 concurrent students submitting the same First Blood task simultaneously (verify single winner, zero deadlocks, p95 < 300ms).
  2. Leaderboard reads under concurrent XP updates (verify p95 < 100ms).
  3. CSV bulk import of 250 students (verify idempotency and < 5s completion).
