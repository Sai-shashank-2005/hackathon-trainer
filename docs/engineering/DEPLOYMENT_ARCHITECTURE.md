# DEVQUEST — Deployment Architecture

> Updated for self-hosted VPS + Docker Compose ([INFRASTRUCTURE_DEPLOYMENT.md](../architecture/INFRASTRUCTURE_DEPLOYMENT.md)).

## 1. Hosting Evaluation & Recommendation

| Option | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Single VPS + Docker Compose + Caddy (Recommended)** | Full control over PostgreSQL 17, `pg.Pool`, `LISTEN/NOTIFY` SSE, cron worker, and MinIO; predictable cost; zero vendor lock-in | Requires VPS patching, automated `pg_dump` backups, and Caddy setup | **Primary Choice** |
| **Managed PaaS (Vercel + Managed Postgres)** | Zero server maintenance | Higher cost at scale; serverless cold starts break persistent `LISTEN/NOTIFY` SSE streams | **Deferred** |

**Trade-off Rationale**: For a 100–200 student hackathon training platform, Vercel + Managed Supabase eliminates DevOps toil while keeping the Next.js codebase portable (standard Node/Docker `output: 'standalone'` remains a 1-line switch if self-hosting is ever needed).

## 2. Domain, HTTPS & Deployment Permissions

- **Domain & HTTPS**: Custom domain (`devquest.<org>`) with automatic TLS 1.3 and HSTS (`max-age=31536000; includeSubDomains`).
- **Preview Deployments**: Every PR gets an ephemeral preview URL wired to **Staging** Supabase (never Production).
- **Deployment Permissions**:
  - Only `main` merges trigger Production deployment.
  - Database migrations to Production require a **manual GitHub Environment approval** by a designated maintainer before `supabase db push` executes.
  - Rollbacks use immutable deployment promotion (`vercel rollback`) + compensating forward SQL fix if schema changed.
