# DEVQUEST — Supabase to Self-Hosted Migration Map

## 1. Repository Audit Inventory

### Current `main` (`a437622`, M0)
- `package.json`: `@supabase/ssr@^0.6.1`, `@supabase/supabase-js@^2.49.4`.
- `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`.
- `.github/workflows/ci.yml`: `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` build placeholders.

### Preserved M1 Draft (`feat/m1-auth-rbac-db-core`, stashed cleanly)
- `supabase/config.jsonc` and `supabase/migrations/20261202110308_*`, `20261202110313_*` (authored, not yet executed).
- `src/lib/supabase/{env,client,server,admin,middleware}.ts`, `src/middleware.ts`.
- `src/modules/iam/{types,schemas,service,index}.ts`, `src/app/api/v1/me/*`, `src/app/auth/callback/route.ts`.
- `src/components/layout/app-shell.tsx`, `src/features/auth/auth-form.tsx`, `src/app/(auth)/*`.
- `tests/unit/iam.test.ts` (12/12 unit tests passing) and `tests/integration/m1-rls-security.test.ts` (authored, not yet run).

---

## 2. Capability Replacement Mapping

| Supabase Capability | Replacement | Compatibility / Notes |
| :--- | :--- | :--- |
| **Supabase PostgreSQL** | Self-hosted `postgres:17-alpine` (Docker Compose) | 100% SQL/RLS/trigger compatible |
| **Supabase JS / PostgREST** | `pg` (`node-postgres`) + `pg.Pool` | Direct parameterized SQL in `src/modules/*/repository.ts` |
| **Supabase CLI Migrations** | `node-pg-migrate` (`db/migrations/*.sql`) | Pure SQL migrations + `pgmigrations` tracking |
| **Supabase Auth (`getUser`)** | **Better Auth** (`better-auth`) + PostgreSQL `auth.*` | `HttpOnly` DB sessions, `scrypt`/`argon2id`, GitHub OAuth, password reset |
| **`auth.uid()` / `TO authenticated`** | `app.current_user_id()` + `TO app_user` via `SET LOCAL` | Transaction-scoped identity safe with `pg.Pool` |
| **Supabase Storage** | **MinIO** (local & VPS) or S3-compatible via `@aws-sdk/client-s3` | Preserves `POST /api/v1/uploads/sign` presigned URL contract |
| **Supabase Realtime** | **SSE** (`GET /api/v1/notifications/stream`) + PG `LISTEN/NOTIFY` | Zero Redis/Kafka; scoped per authenticated `userId` |
| **Supabase Edge Functions** | **Node Cron Worker** (`node-cron` container/script) | Runs `Monday 00:00 Asia/Kolkata` reset & competition alerts |
| **`service_role` bypass** | `app_migrator` / `SECURITY DEFINER` Postgres functions | Never exposed to browser; no `NEXT_PUBLIC_*` secrets |
