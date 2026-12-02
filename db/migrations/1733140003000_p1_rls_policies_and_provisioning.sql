-- Up Migration
-- P1 / M1 Security Helpers, RLS Policies & Idempotent User Provisioning

-- 1. Authorization helpers using transaction-scoped app.current_user_id()
CREATE OR REPLACE FUNCTION app.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = app.current_user_id()
      AND status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION app.is_active_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_active_user() TO app_user;

CREATE OR REPLACE FUNCTION app.has_role(p_role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = app.current_user_id()
      AND role = p_role
  );
$$;

REVOKE ALL ON FUNCTION app.has_role(public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.has_role(public.app_role) TO app_user;

-- 2. Secure user provisioning (called by Better Auth databaseHooks in P2)
-- Always assigns 'student' role; ignores any client-supplied role claims; idempotent.
CREATE OR REPLACE FUNCTION public.provision_new_user(
  p_user_id uuid,
  p_email text,
  p_full_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL,
  p_github_handle text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, github_handle, status)
  VALUES (
    p_user_id,
    COALESCE(p_email, ''),
    NULLIF(BTRIM(COALESCE(p_full_name, '')), ''),
    NULLIF(BTRIM(COALESCE(p_avatar_url, '')), ''),
    NULLIF(BTRIM(COALESCE(p_github_handle, '')), ''),
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, 'student')
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.provision_new_user(uuid, text, text, text, text) FROM PUBLIC, app_user;
GRANT EXECUTE ON FUNCTION public.provision_new_user(uuid, text, text, text, text) TO auth_service;

-- 3. Controlled append-only audit log writer
CREATE OR REPLACE FUNCTION public.record_audit_log(
  p_actor_role public.app_role,
  p_action text,
  p_entity_type text,
  p_entity_id uuid DEFAULT NULL,
  p_before_state jsonb DEFAULT NULL,
  p_after_state jsonb DEFAULT NULL,
  p_request_id text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT app.is_active_user() OR NOT (
    app.has_role('training_admin')
    OR app.has_role('super_admin')
    OR app.has_role('evaluator')
    OR app.has_role('domain_manager')
    OR app.has_role('event_manager')
  ) THEN
    RAISE EXCEPTION 'Unauthorized audit log write attempt';
  END IF;

  INSERT INTO public.admin_audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, request_id
  ) VALUES (
    app.current_user_id(), p_actor_role, p_action, p_entity_type, p_entity_id,
    p_before_state, p_after_state, p_request_id
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_audit_log(public.app_role, text, text, uuid, jsonb, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_audit_log(public.app_role, text, text, uuid, jsonb, jsonb, text) TO app_user;

-- 4. RLS Policies: profiles
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles
  FOR SELECT
  TO app_user
  USING (
    id = app.current_user_id()
    OR (
      app.is_active_user()
      AND (app.has_role('training_admin') OR app.has_role('super_admin'))
    )
  );

CREATE POLICY "profiles_update_own_active"
  ON public.profiles
  FOR UPDATE
  TO app_user
  USING (
    app.is_active_user()
    AND id = app.current_user_id()
  )
  WITH CHECK (
    app.is_active_user()
    AND id = app.current_user_id()
  );

-- 5. RLS Policies: user_roles (prevent privilege escalation)
CREATE POLICY "user_roles_select_own_or_admin"
  ON public.user_roles
  FOR SELECT
  TO app_user
  USING (
    user_id = app.current_user_id()
    OR (
      app.is_active_user()
      AND (app.has_role('training_admin') OR app.has_role('super_admin'))
    )
  );

CREATE POLICY "user_roles_insert_privileged_only"
  ON public.user_roles
  FOR INSERT
  TO app_user
  WITH CHECK (
    app.is_active_user()
    AND (
      app.has_role('super_admin')
      OR (app.has_role('training_admin') AND role <> 'super_admin')
    )
  );

CREATE POLICY "user_roles_delete_privileged_only"
  ON public.user_roles
  FOR DELETE
  TO app_user
  USING (
    app.is_active_user()
    AND (
      app.has_role('super_admin')
      OR (app.has_role('training_admin') AND role <> 'super_admin')
    )
  );

-- 6. RLS Policies: cohorts
CREATE POLICY "cohorts_select_member_or_staff"
  ON public.cohorts
  FOR SELECT
  TO app_user
  USING (
    app.is_active_user()
    AND (
      app.has_role('training_admin')
      OR app.has_role('super_admin')
      OR app.has_role('event_manager')
      OR EXISTS (
        SELECT 1
        FROM public.cohort_members cm
        WHERE cm.cohort_id = id
          AND cm.user_id = app.current_user_id()
      )
    )
  );

CREATE POLICY "cohorts_insert_admin"
  ON public.cohorts
  FOR INSERT
  TO app_user
  WITH CHECK (
    app.is_active_user()
    AND (app.has_role('training_admin') OR app.has_role('super_admin'))
  );

CREATE POLICY "cohorts_update_admin"
  ON public.cohorts
  FOR UPDATE
  TO app_user
  USING (
    app.is_active_user()
    AND (app.has_role('training_admin') OR app.has_role('super_admin'))
  )
  WITH CHECK (
    app.is_active_user()
    AND (app.has_role('training_admin') OR app.has_role('super_admin'))
  );

CREATE POLICY "cohorts_delete_admin"
  ON public.cohorts
  FOR DELETE
  TO app_user
  USING (
    app.is_active_user()
    AND (app.has_role('training_admin') OR app.has_role('super_admin'))
  );

-- 7. RLS Policies: cohort_members
CREATE POLICY "cohort_members_select_own_or_staff"
  ON public.cohort_members
  FOR SELECT
  TO app_user
  USING (
    app.is_active_user()
    AND (
      user_id = app.current_user_id()
      OR app.has_role('training_admin')
      OR app.has_role('super_admin')
      OR app.has_role('event_manager')
    )
  );

CREATE POLICY "cohort_members_insert_admin"
  ON public.cohort_members
  FOR INSERT
  TO app_user
  WITH CHECK (
    app.is_active_user()
    AND (app.has_role('training_admin') OR app.has_role('super_admin'))
  );

CREATE POLICY "cohort_members_delete_admin"
  ON public.cohort_members
  FOR DELETE
  TO app_user
  USING (
    app.is_active_user()
    AND (app.has_role('training_admin') OR app.has_role('super_admin'))
  );

-- 8. RLS Policies: notification_preferences
CREATE POLICY "notification_prefs_select_own"
  ON public.notification_preferences
  FOR SELECT
  TO app_user
  USING (
    app.is_active_user()
    AND user_id = app.current_user_id()
  );

CREATE POLICY "notification_prefs_update_own"
  ON public.notification_preferences
  FOR UPDATE
  TO app_user
  USING (
    app.is_active_user()
    AND user_id = app.current_user_id()
  )
  WITH CHECK (
    app.is_active_user()
    AND user_id = app.current_user_id()
  );

-- 9. RLS Policies: admin_audit_logs
CREATE POLICY "admin_audit_logs_select_admin"
  ON public.admin_audit_logs
  FOR SELECT
  TO app_user
  USING (
    app.is_active_user()
    AND (app.has_role('training_admin') OR app.has_role('super_admin'))
  );

-- Down Migration
DROP POLICY IF EXISTS "admin_audit_logs_select_admin" ON public.admin_audit_logs;
DROP POLICY IF EXISTS "notification_prefs_update_own" ON public.notification_preferences;
DROP POLICY IF EXISTS "notification_prefs_select_own" ON public.notification_preferences;
DROP POLICY IF EXISTS "cohort_members_delete_admin" ON public.cohort_members;
DROP POLICY IF EXISTS "cohort_members_insert_admin" ON public.cohort_members;
DROP POLICY IF EXISTS "cohort_members_select_own_or_staff" ON public.cohort_members;
DROP POLICY IF EXISTS "cohorts_delete_admin" ON public.cohorts;
DROP POLICY IF EXISTS "cohorts_update_admin" ON public.cohorts;
DROP POLICY IF EXISTS "cohorts_insert_admin" ON public.cohorts;
DROP POLICY IF EXISTS "cohorts_select_member_or_staff" ON public.cohorts;
DROP POLICY IF EXISTS "user_roles_delete_privileged_only" ON public.user_roles;
DROP POLICY IF EXISTS "user_roles_insert_privileged_only" ON public.user_roles;
DROP POLICY IF EXISTS "user_roles_select_own_or_admin" ON public.user_roles;
DROP POLICY IF EXISTS "profiles_update_own_active" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
DROP FUNCTION IF EXISTS public.record_audit_log(public.app_role, text, text, uuid, jsonb, jsonb, text);
DROP FUNCTION IF EXISTS public.provision_new_user(uuid, text, text, text, text);
DROP FUNCTION IF EXISTS app.has_role(public.app_role);
DROP FUNCTION IF EXISTS app.is_active_user();
