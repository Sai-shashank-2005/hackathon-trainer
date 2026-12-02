# DEVQUEST — Performance & Scalability Plan

Designed for **100–200 concurrent students** without premature infrastructure (no Redis, Kafka, or microservices).

## 1. Latency & Frontend Targets

| Metric | Target (p95) | Enforcement |
| :--- | :--- | :--- |
| **LCP (Largest Contentful Paint)** | `< 2.0s` | Server Components, optimized fonts (`next/font`), minimal client JS |
| **INP (Interaction to Next Paint)** | `< 150ms` | Optimistic subtask toggles, lean client islands |
| **Standard `GET /api/v1/*`** | `< 150ms` | Indexed queries, `limit <= 50` pagination |
| **Submission `POST` / Review `POST`** | `< 300ms` | Short single-transaction Postgres RPC |
| **Database Simple Queries** | `< 30ms` | Composite & partial indexes from [DATABASE_DESIGN.md](../DATABASE_DESIGN.md) |

## 2. Caching, Pagination, Realtime & Uploads

- **Pagination**: Mandatory on all list endpoints (`default: 20`, `max: 50`); cursor pagination on `xp_ledger`, `notifications`, `admin_audit_logs`.
- **Caching**: `no-store` for user-specific/admin data; `revalidate: 30` (or `Cache-Control: private, max-age=15`) for `/domains` catalogue metadata.
- **Realtime Limits**: 1 filtered channel per active user (`notifications:user_id=eq.<uid>`) + optional competition standings channel only while viewing `/competitions/[slug]`. Well within Supabase Realtime limits for 200 concurrent users.
- **Notification Fan-Out**: Single set-based `INSERT ... SELECT` SQL statement for 100–200 users (< 20ms), avoiding N+1 loops.
- **File Uploads**: Direct browser-to-Supabase-Storage via short-lived signed URLs (`<= 10 MB`, MIME allowlist) so Next.js server memory never buffers binary uploads.
- **Leaderboard Optimization**: Queries `user_stats` (`(total_xp DESC, updated_at ASC)`, `(weekly_xp DESC, updated_at ASC)`) and `user_domain_stats` projections—zero full-table scans on `xp_ledger`.

## 3. Load-Testing Scenarios (Pre-Production Gate)

1. **First Blood Burst Test**: Fire 200 concurrent `POST /api/v1/tasks/{taskId}/submissions` requests against an auto-evaluated First Blood task.
   - *Pass Criteria*: 0 `5xx` errors, 0 deadlocks, `p95 < 300ms`, **exactly 1** `challenge_winners` row created.
2. **Leaderboard Read + Write Mix**: 150 concurrent readers polling `/api/v1/leaderboards/global` & `/weekly` while 20 evaluators approve submissions.
   - *Pass Criteria*: `p95 < 150ms` on reads, `0%` error rate.
3. **CSV Import Stress**: Import 250 student rows via `POST /api/v1/admin/students/import` -> completes `< 5s` with accurate idempotent retry.
