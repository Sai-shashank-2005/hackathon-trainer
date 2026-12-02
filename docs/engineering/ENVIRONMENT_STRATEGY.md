# DEVQUEST — Environment Strategy

> Updated for self-hosted PostgreSQL + Docker Compose ([INFRASTRUCTURE_DEPLOYMENT.md](../architecture/INFRASTRUCTURE_DEPLOYMENT.md)). No credentials are exposed in this planning phase.

## 1. Environment Tiers

| Environment | Purpose | Database & Storage | App Hosting | Data & Seed Policy |
| :--- | :--- | :--- | :--- | :--- |
| **Local Development** | Feature coding, unit/integration/RLS tests | Docker Compose (`postgres:17-alpine` with `devquest_dev` & `devquest_test`, `minio`, `mailpit`) | `next dev` (`http://localhost:3000`) | Deterministic `db/seed.sql` + synthetic test users |
| **Staging / Preview** | PR verification, QA, evaluator UAT, load tests | Isolated Staging Postgres DB + Staging S3/MinIO bucket | Staging VPS / Docker Compose | Synthetic cohort data only (never copy Prod PII) |
| **Production** | Live 100–200+ students & admins | Production VPS `postgres:17-alpine` (internal network only) + MinIO/S3 | Production VPS (`Caddy` TLS -> `nextjs` container) | Initialized via `node-pg-migrate` + curated `github` & `orientation` seed |

## 2. Environment Variable Separation

- **Public (`NEXT_PUBLIC_*` — safe in browser)**:
  - `NEXT_PUBLIC_APP_URL`
- **Server-Only (NEVER `NEXT_PUBLIC_*`, NEVER imported in Client Components)**:
  - `DATABASE_URL` (`app_user` runtime pool), `AUTH_DATABASE_URL` (`auth_service` Better Auth pool), `MIGRATOR_DATABASE_URL` (`app_migrator` migrations only)
  - `AUTH_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
  - `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_EVIDENCE`, `S3_BUCKET_ASSETS`
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- `.env.example` documents variable names with blank/placeholder values; `.env*` files are gitignored and blocked by `.githooks/pre-commit`.

## 3. Backup, Recovery & Monitoring

- **Database Backups**: Daily encrypted `pg_dump --format=custom` synced off-site (S3 / Backblaze B2) with 30-day retention and monthly restore drills.
- **Monitoring & Alerting**:
  - Structured JSON logs (`src/lib/logger.ts`) with Docker `json-file` log rotation.
  - Lightweight error tracking + uptime probe on `/api/v1/domains` alerting on `5xx` spikes or >1s latency.

## 4. Local Docker Compose & Database Operations (P1)

- **Start local PostgreSQL 17**: `docker compose up -d --wait` (starts `devquest-postgres` with `devquest_dev` and `devquest_test` on `127.0.0.1:5432`).
- **Stop (preserving data volume)**: `docker compose down`
- **Reset volume & re-run `db/init/` bootstrap**: `docker compose down -v && docker compose up -d --wait`
- **Run migrations**:
  - Dev: `npm run db:migrate` (rollback: `npm run db:migrate:down -- 1` or `3`)
  - Test: `npm run db:migrate:test` (rollback: `npm run db:migrate:test:down -- 1` or `3`)
- **Local backup / restore**:
  - Backup: `docker exec devquest-postgres pg_dump -U postgres -Fc devquest_dev > devquest_dev.dump`
  - Restore: `docker exec -i devquest-postgres pg_restore -U postgres -d devquest_dev --clean --if-exists < devquest_dev.dump`
