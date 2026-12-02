-- Up Migration
-- P2: Better Auth Tables (auth.sessions, auth.accounts, auth.verifications, auth.rate_limits),
-- Least-Privilege auth_service Grants, Automatic Session Revocation & Invite Activation

CREATE TABLE IF NOT EXISTS auth.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expires_at timestamptz NOT NULL,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth.sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth.sessions (expires_at);

CREATE TABLE IF NOT EXISTS auth.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL,
  provider_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_accounts_user_id ON auth.accounts (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_accounts_provider_account
  ON auth.accounts (provider_id, account_id);

CREATE TABLE IF NOT EXISTS auth.verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_verifications_identifier ON auth.verifications (identifier);

CREATE TABLE IF NOT EXISTS auth.rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  count integer NOT NULL DEFAULT 0,
  last_request bigint NOT NULL
);

-- Strictly isolate auth.* tables from PUBLIC and unprivileged app_user
REVOKE ALL ON auth.sessions, auth.accounts, auth.verifications, auth.rate_limits FROM PUBLIC, app_user;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON auth.sessions, auth.accounts, auth.verifications, auth.rate_limits
  TO auth_service;

-- Allow auth_service to inspect ONLY (id, status) on public.profiles for fail-closed session gates
GRANT SELECT (id, status) ON public.profiles TO auth_service;

CREATE POLICY "profiles_select_status_auth_service"
  ON public.profiles
  FOR SELECT
  TO auth_service
  USING (true);

-- Immediately revoke all database sessions when an account is suspended or deactivated
CREATE OR REPLACE FUNCTION public.revoke_user_sessions_on_inactive()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NEW.status IN ('suspended', 'deactivated')
     AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    DELETE FROM auth.sessions WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_user_sessions_on_inactive() FROM PUBLIC;

CREATE TRIGGER trg_profiles_revoke_sessions_on_inactive
  AFTER UPDATE OF status ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.revoke_user_sessions_on_inactive();

-- Controlled invite activation: transitions 'invited' -> 'active' only (never reactivates suspended/deactivated)
CREATE OR REPLACE FUNCTION public.activate_invited_user(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.profiles
  SET status = 'active'
  WHERE id = p_user_id
    AND status = 'invited';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_invited_user(uuid) FROM PUBLIC, app_user;
GRANT EXECUTE ON FUNCTION public.activate_invited_user(uuid) TO auth_service;

-- Down Migration
REVOKE EXECUTE ON FUNCTION public.activate_invited_user(uuid) FROM auth_service;
DROP FUNCTION IF EXISTS public.activate_invited_user(uuid);
DROP TRIGGER IF EXISTS trg_profiles_revoke_sessions_on_inactive ON public.profiles;
DROP FUNCTION IF EXISTS public.revoke_user_sessions_on_inactive();
DROP POLICY IF EXISTS "profiles_select_status_auth_service" ON public.profiles;
REVOKE SELECT (id, status) ON public.profiles FROM auth_service;
DROP TABLE IF EXISTS auth.rate_limits;
DROP TABLE IF EXISTS auth.verifications;
DROP TABLE IF EXISTS auth.accounts;
DROP TABLE IF EXISTS auth.sessions;
