-- Up Migration
-- P1 / M1 Core Identity, Additive RBAC, Cohorts, Notification Preferences & Append-Only Audit Logs

CREATE TYPE public.app_role AS ENUM (
  'student',
  'evaluator',
  'domain_manager',
  'event_manager',
  'training_admin',
  'super_admin'
);

CREATE TYPE public.account_status AS ENUM (
  'invited',
  'active',
  'suspended',
  'deactivated'
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  username text UNIQUE,
  full_name text,
  avatar_url text,
  github_handle text,
  bio text,
  status public.account_status NOT NULL DEFAULT 'active',
  onboarding_completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_len CHECK (username IS NULL OR char_length(username) BETWEEN 3 AND 32),
  CONSTRAINT profiles_bio_len CHECK (bio IS NULL OR char_length(bio) <= 500)
);

CREATE INDEX idx_profiles_status ON public.profiles (status);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_roles_user_role UNIQUE (user_id, role)
);

CREATE INDEX idx_user_roles_user_id ON public.user_roles (user_id);

CREATE TABLE public.cohorts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  start_date date,
  end_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_cohorts_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

CREATE TABLE public.cohort_members (
  cohort_id uuid NOT NULL REFERENCES public.cohorts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cohort_id, user_id)
);

CREATE INDEX idx_cohort_members_user_id ON public.cohort_members (user_id);

CREATE TABLE public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  in_app_enabled boolean NOT NULL DEFAULT true,
  domain_published boolean NOT NULL DEFAULT true,
  task_published boolean NOT NULL DEFAULT true,
  submission_reviewed boolean NOT NULL DEFAULT true,
  achievement_unlocked boolean NOT NULL DEFAULT true,
  competition_updates boolean NOT NULL DEFAULT true,
  announcements boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Immutable historical actor UUID (no ON DELETE SET NULL so append-only trigger is never violated)
  actor_id uuid,
  actor_role public.app_role,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  before_state jsonb,
  after_state jsonb,
  ip_address inet,
  user_agent text,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_audit_logs_created_at ON public.admin_audit_logs (created_at DESC);
CREATE INDEX idx_admin_audit_logs_entity ON public.admin_audit_logs (entity_type, entity_id);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_logs is append-only and cannot be modified or deleted';
END;
$$;

CREATE TRIGGER trg_admin_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.admin_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Enable Row-Level Security on all tables (app_user/auth_service are non-owners with NOBYPASSRLS;
-- table owner app_migrator intentionally retains owner access for migrations & SECURITY DEFINER helpers).
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohort_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Least-privilege table and column grants
REVOKE ALL ON public.profiles FROM PUBLIC, app_user, auth_service;
GRANT SELECT ON public.profiles TO app_user;
-- Column-level restriction: app_user can ONLY update safe self-profile columns
GRANT UPDATE (username, full_name, avatar_url, github_handle, bio) ON public.profiles TO app_user;
-- Better Auth role may only read id and account status
GRANT SELECT (id, status) ON public.profiles TO auth_service;

REVOKE ALL ON public.user_roles FROM PUBLIC, app_user, auth_service;
GRANT SELECT, INSERT, DELETE ON public.user_roles TO app_user;

REVOKE ALL ON public.cohorts FROM PUBLIC, app_user, auth_service;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cohorts TO app_user;

REVOKE ALL ON public.cohort_members FROM PUBLIC, app_user, auth_service;
GRANT SELECT, INSERT, DELETE ON public.cohort_members TO app_user;

REVOKE ALL ON public.notification_preferences FROM PUBLIC, app_user, auth_service;
GRANT SELECT, UPDATE ON public.notification_preferences TO app_user;

REVOKE ALL ON public.admin_audit_logs FROM PUBLIC, app_user, auth_service;
GRANT SELECT ON public.admin_audit_logs TO app_user;

-- Down Migration
DROP TABLE IF EXISTS public.admin_audit_logs;
DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();
DROP TABLE IF EXISTS public.notification_preferences;
DROP TABLE IF EXISTS public.cohort_members;
DROP TABLE IF EXISTS public.cohorts;
DROP TABLE IF EXISTS public.user_roles;
DROP TABLE IF EXISTS public.profiles;
DROP FUNCTION IF EXISTS public.set_updated_at();
DROP TYPE IF EXISTS public.account_status;
DROP TYPE IF EXISTS public.app_role;
