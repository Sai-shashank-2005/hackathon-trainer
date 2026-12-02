# DEVQUEST — Self-Hosted Database Security & RLS Architecture

Preserves defense-in-depth PostgreSQL RLS, column-level protection, privilege escalation prevention, and append-only audit logs without Supabase.

---

## 1. Database Roles & Least Privilege

| Postgres Role | Attributes | Purpose |
| :--- | :--- | :--- |
| `postgres` | `SUPERUSER` | Emergency admin / backup only; **never** used by application runtime |
| `app_migrator` | `NOSUPERUSER`, schema owner | Runs `node-pg-migrate` DDL migrations and owns `SECURITY DEFINER` functions |
| `app_user` | `NOSUPERUSER`, `NOCREATEDB`, `NOBYPASSRLS` | Used by Next.js `pg.Pool` for all user requests; **subject to all RLS policies** |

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
   - `BEFORE UPDATE OR DELETE` trigger (`prevent_audit_log_mutation()`) raises an exception even for privileged roles.
   - Server inserts audit rows via `public.record_audit_log(...)` (`SECURITY DEFINER`).
4. **Immutable XP Ledger & Atomic First Blood**:
   - `xp_ledger`, `challenge_winners`, `user_stats`, and `user_domain_stats` grant `SELECT` only to `app_user`; all mutations execute inside `evaluate_submission()` (`SECURITY DEFINER`).
