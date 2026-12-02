# DEVQUEST — Environment Strategy

> No Supabase projects are created or credentials exposed in this planning phase.

## 1. Environment Tiers

| Environment | Purpose | Supabase Backend | App Hosting | Data & Seed Policy |
| :--- | :--- | :--- | :--- | :--- |
| **Local Development** | Feature coding, unit/integration/RLS tests | Local Supabase CLI (`supabase start` in Docker) | `next dev` (`http://localhost:3000`) | Deterministic `supabase/seed.sql` + synthetic test users |
| **Staging / Preview** | PR verification, QA, evaluator UAT, load tests | Dedicated Staging Supabase Project (isolated from Prod) | Vercel Preview / Staging URL | Synthetic cohort data only (never copy Prod PII) |
| **Production** | Live 100–200+ students & admins | Dedicated Production Supabase Project | Vercel Production (`https://devquest.<domain>`) | Initialized via migrations + curated `github` & `orientation` seed |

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
