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
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `NEXT_PUBLIC_APP_URL`
- **Server-Only (NEVER `NEXT_PUBLIC_*`, NEVER imported in Client Components)**:
  - `SUPABASE_SERVICE_ROLE_KEY` (used strictly for admin user provisioning / CSV import)
  - `DATABASE_URL` (transaction pooler for CI migrations/scripts only)
- `.env.example` documents variable names with blank/placeholder values; `.env*` files are gitignored and blocked by `.githooks/pre-commit`.

## 3. Backup, Recovery & Monitoring

- **Database Backups**: Daily automated Supabase backups + Point-in-Time Recovery (PITR) enabled for Production before cohort launch.
- **Monitoring & Alerting**:
  - Structured JSON logs (`src/lib/logger.ts`) shipped to Vercel Logs / Log Drain.
  - Lightweight error tracking (e.g., Sentry) + uptime probe on `/api/v1/domains` alerting on `5xx` spikes or >1s latency.
