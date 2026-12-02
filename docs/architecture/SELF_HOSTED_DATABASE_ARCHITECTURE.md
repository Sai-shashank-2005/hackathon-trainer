# DEVQUEST — Self-Hosted PostgreSQL Database Architecture

> **Status**: P1 Foundation Implemented (`docker-compose.yml`, `db/init/`, `db/migrations/`, `src/lib/db/`, `src/modules/iam/`).  
> **Preserves**: All 31 normalized tables in [DATABASE_DESIGN.md](../DATABASE_DESIGN.md), 6-role RBAC, immutable `xp_ledger`, atomic `challenge_winners` First Blood, and `task_versions`.

---

## 1. Driver, Pooling & Migration Tooling

| Concern | Previous (Supabase) | New (Self-Hosted PostgreSQL) | Rationale |
| :--- | :--- | :--- | :--- |
| **Database Engine** | Managed Supabase Postgres 17 | Self-hosted `postgres:17-alpine` (Docker Compose) | Identical PostgreSQL 17 SQL, JSONB, RLS, and trigger semantics |
| **Node.js Driver** | `@supabase/supabase-js` (PostgREST) | `pg` (`node-postgres`) + `pg.Pool` | Direct parameterized SQL, explicit `BEGIN`/`COMMIT` transactions, `SET LOCAL` support, `LISTEN/NOTIFY` |
| **Connection Pooling** | Supavisor | `pg.Pool` (`max: 20`, `idleTimeoutMillis: 30000`) | Sufficient for 100–200 students on single/dual Next.js instances; add PgBouncer only if scaling horizontally |
| **Migration Tool** | Supabase CLI (`supabase/migrations/`) | `node-pg-migrate` (pure SQL migrations in `db/migrations/`) | Zero external binary required; tracks `pgmigrations`; works identically in local, CI, and VPS |
| **Query Pattern** | PostgREST + RPC | Typed repository functions (`src/modules/*/repository.ts`) + PostgreSQL functions | Preserves clean modular monolith boundaries without ORM magic |

---

## 2. Schema Layout (`auth`, `app`, `public`)

```text
PostgreSQL 17 Cluster (devquest_dev / devquest_test / devquest_prod)
├── auth.*      ──▶ Better Auth tables (users, sessions, accounts, verifications)
├── app.*       ──▶ Security helpers: app.current_user_id(), app.is_active_user(), app.has_role()
└── public.*    ──▶ All 31 DEVQUEST domain tables (profiles.id -> auth.users(id))
```

### Key Compatibility Adjustments to the 31-Table Design
1. **`auth.users(id)`**: Owned by Better Auth (`uuid` primary key) instead of Supabase GoTrue `auth.users`. All foreign keys from `public.profiles(id)` remain identical.
2. **Account Provisioning**: Instead of a GoTrue trigger on `auth.users`, Better Auth's `databaseHooks.user.create.after` calls `public.provision_new_user(p_user_id, p_email, p_full_name, p_avatar_url)` inside PostgreSQL (always assigns `'student'` role, ignores client role claims, idempotent `ON CONFLICT DO NOTHING`).
3. **Transaction-Scoped Identity**: Every request executes queries inside `withUserContext(userId, fn)` which begins a transaction and runs `SELECT set_config('app.current_user_id', $1, true)` (`SET LOCAL`) before executing RLS-protected queries.

---

## 3. Connection & Transaction Lifecycle

```mermaid
sequenceDiagram
    participant Handler as Next.js Route / RSC
    participant Pool as pg.Pool (app_user)
    participant PG as PostgreSQL 17 (RLS)
    Handler->>Pool: withUserContext(userId, fn)
    Pool->>PG: BEGIN
    Pool->>PG: SELECT set_config('app.current_user_id', userId, true)
    Handler->>PG: Parameterized SQL (SELECT/INSERT/UPDATE)
    PG->>PG: RLS evaluates app.current_user_id()
    Pool->>PG: COMMIT (app.current_user_id auto-cleared)
```

- **Fail-Closed Guarantee**: If `withUserContext` is bypassed, `app.current_user_id()` returns `NULL` and RLS denies all `app_user` row access.
- **Connection Pool Safety**: Because `set_config(..., true)` is transaction-scoped (`SET LOCAL`), pooled connections never leak a previous user's identity on `COMMIT` or `ROLLBACK`.
- **Implemented Modules (P1)**:
  - `db/init/01-init-databases-and-roles.sql`: Idempotent bootstrap for `devquest_dev`, `devquest_test`, `app_migrator`, `app_user` (`NOBYPASSRLS`), and `auth_service`.
  - `db/migrations/1733140001000_p1_schemas_and_app_helpers.sql`, `1733140002000_p1_m1_core_identity_rbac.sql`, `1733140003000_p1_rls_policies_and_provisioning.sql`.
  - `src/lib/db/`: `env.ts` (`getDbConfig`), `pool.ts` (`getDbPool`, `closeDbPool`, `checkDbHealth`), `context.ts` (`withUserContext`, `withEmptyContext`).
