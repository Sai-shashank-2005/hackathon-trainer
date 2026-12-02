# DEVQUEST — Deployment Architecture

## 1. Hosting Evaluation & Recommendation

| Option | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Vercel + Managed Supabase (Recommended)** | Zero-config Next.js App Router, instant PR Preview Deployments, automatic TLS/HTTPS, edge CDN, fast rollbacks | Vendor-coupled edge features if used heavily (avoided by keeping standard Route Handlers) | **Primary Choice** |
| **Self-Hosted Docker (`next start` on VPS/Coolify/Fly.io)** | Full control over long-running processes & predictable fixed cost | Manual TLS/reverse-proxy, preview-env scripting, and zero-downtime deploy maintenance | **Secondary / Fallback** |

**Trade-off Rationale**: For a 100–200 student hackathon training platform, Vercel + Managed Supabase eliminates DevOps toil while keeping the Next.js codebase portable (standard Node/Docker `output: 'standalone'` remains a 1-line switch if self-hosting is ever needed).

## 2. Domain, HTTPS & Deployment Permissions

- **Domain & HTTPS**: Custom domain (`devquest.<org>`) with automatic TLS 1.3 and HSTS (`max-age=31536000; includeSubDomains`).
- **Preview Deployments**: Every PR gets an ephemeral preview URL wired to **Staging** Supabase (never Production).
- **Deployment Permissions**:
  - Only `main` merges trigger Production deployment.
  - Database migrations to Production require a **manual GitHub Environment approval** by a designated maintainer before `supabase db push` executes.
  - Rollbacks use immutable deployment promotion (`vercel rollback`) + compensating forward SQL fix if schema changed.
