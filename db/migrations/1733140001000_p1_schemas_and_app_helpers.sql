-- Up Migration
-- P1 Foundation: App Security Helper Schema, Auth Prerequisite Table & Transaction-Scoped Identity

CREATE SCHEMA IF NOT EXISTS app;
CREATE SCHEMA IF NOT EXISTS auth;

-- Transaction-scoped user identity replacement for Supabase auth.uid().
-- Returns NULL when app.current_user_id is unset or empty, ensuring RLS fails closed.
CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$;

REVOKE ALL ON FUNCTION app.current_user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.current_user_id() TO app_user;

-- Minimal auth.users prerequisite for profiles FK; extended by Better Auth in P2.
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  name text,
  image text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT USAGE ON SCHEMA auth TO auth_service;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.users TO auth_service;
REVOKE ALL ON auth.users FROM PUBLIC, app_user;

-- Down Migration
DROP TABLE IF EXISTS auth.users;
DROP FUNCTION IF EXISTS app.current_user_id();
