# DEVQUEST — Self-Hosted PostgreSQL Migration Plan

## 1. Migration Sequence & Dependencies

| Step | Scope | Dependencies | Verification |
| :--- | :--- | :--- | :--- |
| **P1: Docker, DB & M1 Backend Port (Done)** | `docker-compose.yml` (`postgres:17-alpine`), `pg` + `node-pg-migrate`, `app_migrator`/`app_user`/`auth_service`, `app.current_user_id()`, M1 core schema & RLS (`0001`–`0003`), `src/lib/db/`, `src/modules/iam/` | Phase 0 Approval | `docker compose up -d --wait` healthy; clean `migrate up/down`; 25/25 unit & `devquest_test` RLS tests pass |
| **P2: Better Auth & M1 UI/Routes (Next)** | Install `better-auth`, extend `auth.*` tables (`sessions`, `accounts`, `verifications`), port `/api/v1/me*` HTTP routes, `(auth)/*` frontend, and `app-shell.tsx` | P1 | End-to-end session login/logout, `provision_new_user` hook, and Playwright auth smoke tests pass |
| **P3: Storage & SSE Abstraction** | Add S3/MinIO presigner (`src/lib/storage/`) and PG `LISTEN/NOTIFY` SSE helper (`src/lib/realtime/`) | P1 | Signed upload & SSE stream integration tests pass |
| **P4: Continue M2–M5** | Execute M2 (Curriculum & GitHub Seed), M3 (Submissions & Gamification), M4 (Admin & Competitions), M5 (Notifications & Cron Worker) | P2, P3 | M2–M5 acceptance gates & First Blood 200-concurrency test |

## 2. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Forgetting `withUserContext()` on a query** | `app.current_user_id()` is `NULL` -> query fails closed (0 rows) | Enforce `withUserContext` wrapper in repository layer + integration tests |
| **Identity leak across pooled connections** | Cross-user data exposure | Always use `set_config('app.current_user_id', $1, true)` (`SET LOCAL`) inside `BEGIN`/`COMMIT` |
| **VPS PostgreSQL data loss** | Loss of student XP/submissions | Automated daily encrypted `pg_dump` to off-site S3/B2 + monthly restore drills |
| **Email deliverability (invites/resets)** | Students miss invite links | Use `mailpit` locally and transactional SMTP (Resend/Postmark/SES) in production |

## 3. Rollback Strategy

- **Migration Rollback (`node-pg-migrate`)**:
  - Roll back the latest migration: `npm run db:migrate:down -- 1` (or `npm run db:migrate:test:down -- 1` for `devquest_test`).
  - Roll back all P1 migrations cleanly: `npm run db:migrate:down -- 3` (or `npm run db:migrate:down -- all`).
- **Existing Supabase Sydney Project**: Retained untouched (`ap-southeast-2`)—zero destructive actions taken.
- **Git Branch Isolation**: All M0 baseline remains intact on `main`; Supabase M1 draft remains preserved on `feat/m1-auth-rbac-db-core` (`stash@{0}`).

## 4. Unresolved Decisions Before Implementation (P1)

1. **Production Object Storage**: Confirm whether Production VPS will run self-hosted **MinIO** on the VPS or use an external S3-compatible bucket (e.g., Cloudflare R2 / Backblaze B2).
2. **Production SMTP Provider**: Confirm transactional email provider for invite & password-reset emails (e.g., Resend, Postmark, AWS SES, or custom SMTP).

## 5. Readiness Verdict

**P1 COMPLETE — READY FOR P2 (BETTER AUTH & M1 ROUTES/UI)**. P1 local PostgreSQL 17, `pg`/`node-pg-migrate`, M1 core schema & RLS, `src/lib/db/`, and `src/modules/iam/` are implemented and verified against `devquest_test`.
