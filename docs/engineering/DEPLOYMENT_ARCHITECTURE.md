# DEVQUEST — Deployment Architecture

> Updated for self-hosted VPS + Docker Compose ([INFRASTRUCTURE_DEPLOYMENT.md](../architecture/INFRASTRUCTURE_DEPLOYMENT.md)).

## 1. Hosting Evaluation & Recommendation

| Option | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Single VPS + Docker Compose + Caddy (Recommended)** | Full control over PostgreSQL 17, `pg.Pool`, `LISTEN/NOTIFY` SSE, cron worker, and MinIO; predictable cost; zero vendor lock-in | Requires VPS patching, automated `pg_dump` backups, and Caddy setup | **Primary Choice** |
| **Managed PaaS (Vercel + Managed Postgres)** | Zero server maintenance | Higher cost at scale; serverless cold starts break persistent `LISTEN/NOTIFY` SSE streams | **Deferred** |

**Trade-off Rationale**: For a 100–200 student hackathon training platform, a single VPS running Docker Compose + Caddy + PostgreSQL 17 keeps persistent `pg.Pool` connections, `LISTEN/NOTIFY` SSE streams, MinIO, and `node-cron` co-located with predictable cost and zero vendor lock-in.

## 2. Domain, HTTPS & Deployment Permissions

- **Domain & HTTPS**: Custom domain (`devquest.<org>`) fronted by **Caddy** with automatic Let's Encrypt TLS 1.3 and HSTS (`max-age=31536000; includeSubDomains`).
- **Staging Deployments**: PRs / staging branch deploy to an isolated Staging Docker Compose stack (never Production).
- **Deployment Permissions**:
  - Only `main` merges trigger Production deployment.
  - Database migrations to Production require a **manual GitHub Environment approval** by a designated maintainer before `node-pg-migrate up` executes as `app_migrator`.
  - Rollbacks redeploy the previous tagged Docker image + compensating forward SQL fix if schema changed.
