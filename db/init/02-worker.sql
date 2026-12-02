-- Local development only. Production uses init-prod with injected credentials.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'worker_service') THEN
    CREATE ROLE worker_service LOGIN PASSWORD 'devquest_worker_local' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;
\connect devquest_dev
GRANT USAGE ON SCHEMA public TO worker_service;
\connect devquest_test
GRANT USAGE ON SCHEMA public TO worker_service;
