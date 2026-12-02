# DEVQUEST — Self-Hosted Database Security & RLS Architecture

Preserves defense-in-depth PostgreSQL RLS, column-level protection, privilege escalation prevention, and append-only audit logs without Supabase.

---

## 1. Database Roles & Least Privilege

| Postgres Role | Attributes & Ownership | Grants & Scope | Prohibited Actions |
| :--- | :--- | :--- | :--- |
| `postgres` | `SUPERUSER` | Emergency admin / `pg_dump` backup only | **Never** used by application runtime or auth |
| `app_migrator` | `NOSUPERUSER`, owns `public.*` & `app.*` | Runs `node-pg-migrate` DDL migrations and owns `SECURITY DEFINER` functions | **Never** used for normal authentication or request-time queries |
| `auth_service` | `NOSUPERUSER`, `NOCREATEDB`, `NOBYPASSRLS`, owns `auth.*` | Dedicated Better Auth `pg.Pool` role; full `SELECT/INSERT/UPDATE/DELETE` on `auth.*` + `EXECUTE` on `public.provision_new_user(...)` and `SELECT (id, status)` on `public.profiles` for session-status checks | **No** `public.*` DDL, **no** write access to `public.user_roles`, `xp_ledger`, or `admin_audit_logs` |
| `app_user` | `NOSUPERUSER`, `NOCREATEDB`, `NOBYPASSRLS` | Used by Next.js `pg.Pool` for all user requests inside `withUserContext()`; **subject to all RLS policies** | **No** `auth.*` access, **no** DDL, **no** bypass of RLS |

```sql
-- Role separation grants (applied in P1/P2 migrations)
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public, app TO app_user;
GRANT USAGE ON SCHEMA auth TO auth_service;
GRANT USAGE ON SCHEMA public TO auth_service;
GRANT EXECUTE ON FUNCTION public.provision_new_user(uuid, text, text, text) TO auth_service;
```

---

## 2. Transaction-Scoped Identity & `auth.uid()` Replacement

```sql
CREATE SCHEMA IF NOT EXISTS app;

CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION app.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = app.current_user_id() AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION app.has_role(p_role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = app.current_user_id() AND role = p_role
  );
$$;

REVOKE ALL ON FUNCTION app.is_active_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_active_user() TO app_user;
REVOKE ALL ON FUNCTION app.has_role(public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.has_role(public.app_role) TO app_user;
```

- **Connection Pooling Compatibility**: `set_config('app.current_user_id', userId, true)` (`is_local = true`) binds the identity strictly to the active transaction. When `COMMIT` or `ROLLBACK` runs, PostgreSQL automatically resets `app.current_user_id` before returning the connection to `pg.Pool`.

---

## 3. Preserved M1 & Gamification Security Controls

1. **Profile Column-Level Protection**:
   - `REVOKE ALL ON public.profiles FROM PUBLIC, app_user;`
   - `GRANT SELECT ON public.profiles TO app_user;`
   - `GRANT UPDATE (username, full_name, avatar_url, github_handle, bio) ON public.profiles TO app_user;`
   - Prevents updating `status`, `onboarding_completed_at`, `email`, or `id` even if an endpoint bug passes extra fields.
2. **RBAC Privilege Escalation Prevention**:
   - `user_roles` policies allow `INSERT`/`DELETE` **only** when `app.is_active_user()` and (`app.has_role('super_admin')` OR (`app.has_role('training_admin') AND role <> 'super_admin'`)).
   - `public.provision_new_user()` (`SECURITY DEFINER`, `SET search_path = public, auth, pg_temp`) always assigns `'student'` and ignores any client metadata.
3. **Append-Only Audit Logs**:
   - `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.admin_audit_logs FROM app_user;`
   - `BEFORE UPDATE OR DELETE` trigger (`prevent_audit_log_mutation()`) raises an exception even for privileged roles; `actor_id` is stored as an immutable UUID without `ON DELETE SET NULL` so user cleanup never conflicts with append-only enforcement.
   - Server inserts audit rows via `public.record_audit_log(...)` (`SECURITY DEFINER` owned by `app_migrator`).
4. **Immutable XP Ledger & Atomic First Blood**:
   - `xp_ledger`, `challenge_winners`, `user_stats`, and `user_domain_stats` grant `SELECT` only to `app_user`; all mutations execute inside `evaluate_submission()` (`SECURITY DEFINER`).
5. **P1 Verification**: Verified by `tests/integration/p1-postgres-rls.test.ts` against `devquest_test` (`app_user` `NOBYPASSRLS`, fail-closed `withEmptyContext`, pooled rollback isolation, concurrent `withUserContext` isolation, 6-role RBAC escalation prevention, column-level `profiles` protection, and append-only `admin_audit_logs`).
