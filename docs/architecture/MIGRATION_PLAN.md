# DEVQUEST — Self-Hosted PostgreSQL Migration Plan

## 1. Migration Sequence & Dependencies

| Step | Scope | Dependencies | Verification |
| :--- | :--- | :--- | :--- |
| **P1: Docker & DB Bootstrap** | Add `docker-compose.yml` (`postgres:17-alpine`, `minio`, `mailpit`), `pg` + `node-pg-migrate`, `app_migrator` & `app_user` roles, `app.current_user_id()` | Phase 0 Approval | `docker compose up -d` healthy; `devquest_dev` & `devquest_test` reachable |
| **P2: Auth & M1 Schema** | Install `better-auth`, run `auth.*` + M1 `public.*` migrations (`0001`, `0002`), port `src/modules/iam/` + `/api/v1/me*` + `(auth)/*` | P1 | Clean `migrate up/down`, 100% RLS positive & negative tests pass against `devquest_test` |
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

- **Existing Supabase Sydney Project**: Retained untouched (`ap-southeast-2`)—zero destructive actions taken.
- **Git Branch Isolation**: All M0 baseline remains intact on `main`; Supabase M1 draft remains preserved on `feat/m1-auth-rbac-db-core` stash.

## 4. Unresolved Decisions Before Implementation (P1)

1. **Production Object Storage**: Confirm whether Production VPS will run self-hosted **MinIO** on the VPS or use an external S3-compatible bucket (e.g., Cloudflare R2 / Backblaze B2).
2. **Production SMTP Provider**: Confirm transactional email provider for invite & password-reset emails (e.g., Resend, Postmark, AWS SES, or custom SMTP).

## 5. Readiness Verdict

**READY FOR P1 (SELF-HOSTED FOUNDATION & M1 PORT)** upon approval of this Phase 0 migration architecture and the 2 operational decisions above.
