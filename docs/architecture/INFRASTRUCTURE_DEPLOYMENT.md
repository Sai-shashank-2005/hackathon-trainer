# DEVQUEST — Self-Hosted Infrastructure & Deployment Architecture

No Kubernetes, no microservices—clean Docker Compose for both Local Development and Production VPS.

---

## 1. Local Development Topology (`docker-compose.yml`)

| Service | Image | Purpose | Persistent Volume & Healthcheck |
| :--- | :--- | :--- | :--- |
| `postgres` | `postgres:17-alpine` | Primary DB (`devquest_dev` + `devquest_test`) | `pg_data:/var/lib/postgresql/data` · `pg_isready -U postgres` |
| `minio` | `minio/minio:latest` | Local S3-compatible object storage (`submission-evidence`, `domain-assets`) | `minio_data:/data` · `curl -f http://localhost:9000/minio/health/live` |
| `mailpit` | `axllent/mailpit:latest` | Local SMTP capture for invite/password-reset emails | Port `1025` (SMTP), `8025` (Web UI) |

---

## 2. Production VPS Topology (`docker-compose.prod.yml`)

```text
Internet (HTTPS :443 / :80)
   │
   ▼
[ Caddy Reverse Proxy ]  (Auto Let's Encrypt TLS 1.3, HSTS, Security Headers)
   │  (Internal Docker Bridge Network: devquest_internal)
   ├──▶ [ Next.js App Container ]  (:3000 — App Router, /api/v1, Better Auth, SSE)
   │       ├──▶ [ PostgreSQL 17 Container ]  (:5432, internal only, NEVER bound to 0.0.0.0)
   │       ├──▶ [ MinIO / S3 Storage ]       (Presigned URLs via Caddy /storage or S3 endpoint)
   │       └──▶ [ Cron Worker Container ]    (node-cron: Monday 00:00 IST reset, competition alerts)
```

### Network Isolation & TLS
- **Database Isolation**: PostgreSQL `5432` is attached **only** to `devquest_internal` (and optionally `127.0.0.1:5432` for SSH-tunneled admin maintenance)—never exposed on public `0.0.0.0`.
- **Reverse Proxy**: Caddy terminates TLS automatically via Let's Encrypt, enforces `Strict-Transport-Security`, and proxies `/api/v1/notifications/stream` (SSE) with buffering disabled.

---

## 3. Backups, Restore, Monitoring & Secrets

- **Automated Backups**: Daily `pg_dump --format=custom` via cron at `02:00 IST`, encrypted (`age`/`gpg`) and synced off-site (Backblaze B2 / S3) with 30-day retention.
- **Restore Verification**: Monthly automated restore drill into an ephemeral `devquest_restore_test` DB verifying row counts and checksums.
- **Monitoring & Logging**: Structured JSON logs (`src/lib/logger.ts`) -> Docker `json-file` log rotation + external uptime probe on `GET /api/v1/health` + disk/memory alerts on VPS (`>80%` threshold).
- **Environment Secrets** (`.env.production` on VPS with `chmod 600`, never in Git):
  - `DATABASE_URL` (`app_user` runtime), `MIGRATOR_DATABASE_URL` (`app_migrator` CI/deploy only)
  - `AUTH_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
  - `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_EVIDENCE`, `S3_BUCKET_ASSETS`
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
