-- DEVQUEST P1 Local Bootstrap: Databases & Least-Privilege Roles
-- Executed automatically on fresh Docker volume init; safe & idempotent.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_migrator') THEN
    CREATE ROLE app_migrator WITH LOGIN PASSWORD 'devquest_migrator_local' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user WITH LOGIN PASSWORD 'devquest_app_local' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_service') THEN
    CREATE ROLE auth_service WITH LOGIN PASSWORD 'devquest_auth_local' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

-- Create dedicated test database (devquest_dev is created by POSTGRES_DB)
SELECT 'CREATE DATABASE devquest_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'devquest_test')\gexec

-- Configure devquest_dev permissions
\connect devquest_dev
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT, CREATE ON DATABASE devquest_dev TO app_migrator;
GRANT ALL ON SCHEMA public TO app_migrator;
ALTER SCHEMA public OWNER TO app_migrator;
CREATE SCHEMA IF NOT EXISTS app AUTHORIZATION app_migrator;
CREATE SCHEMA IF NOT EXISTS auth AUTHORIZATION auth_service;
GRANT USAGE, CREATE ON SCHEMA auth TO app_migrator;
GRANT USAGE ON SCHEMA public, app TO app_user;
GRANT USAGE ON SCHEMA public TO auth_service;

-- Configure devquest_test permissions identically
\connect devquest_test
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT, CREATE ON DATABASE devquest_test TO app_migrator;
GRANT ALL ON SCHEMA public TO app_migrator;
ALTER SCHEMA public OWNER TO app_migrator;
CREATE SCHEMA IF NOT EXISTS app AUTHORIZATION app_migrator;
CREATE SCHEMA IF NOT EXISTS auth AUTHORIZATION auth_service;
GRANT USAGE, CREATE ON SCHEMA auth TO app_migrator;
GRANT USAGE ON SCHEMA public, app TO app_user;
GRANT USAGE ON SCHEMA public TO auth_service;
