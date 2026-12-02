# ADR-0005: Self-Hosted PostgreSQL, Better Auth, MinIO & SSE (Infrastructure Migration)

- **Status**: Proposed (Phase 0)
- **Date**: 2026-12-02
- **Supersedes (Infra Portion)**: [ADR-0001](./0001-modular-monolith-nextjs-supabase.md) (keeps modular monolith, replaces managed Supabase services)

## Context
DEVQUEST is migrating from managed Supabase services to self-hosted PostgreSQL via Docker Compose (local) and a dedicated VPS (production), while preserving the 31-table schema, 6-role RBAC, Next.js App Router modular monolith, and API contracts.

## Decision
1. **Database**: Self-hosted `postgres:17-alpine` with `pg` (`node-postgres`) + `node-pg-migrate`.
2. **Auth**: **Better Auth** (`better-auth`) with PostgreSQL `auth.*` tables and `HttpOnly` DB-backed sessions.
3. **RLS Identity**: Transaction-scoped `SET LOCAL app.current_user_id` via `withUserContext()` and `app.current_user_id()` helper under unprivileged `app_user` role (`NOBYPASSRLS`).
4. **Storage, Realtime & Jobs**: MinIO / S3 presigned URLs, PostgreSQL `LISTEN/NOTIFY` -> SSE, and `node-cron` worker.

## Consequences
- Zero vendor lock-in; full control over PostgreSQL, backups, and immediate session revocation.
- Existing Sydney Supabase project remains untouched as a safe fallback until cutover.
