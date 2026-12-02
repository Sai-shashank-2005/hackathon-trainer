# DEVQUEST — API Architecture

## 1. API Style & Versioning

- **Style**: RESTful JSON over HTTPS under versioned prefix `/api/v1`.
- **Specification**: [openapi.yaml](./openapi.yaml) (OpenAPI `3.1.0`), [API_ENDPOINT_CATALOGUE.md](./API_ENDPOINT_CATALOGUE.md) (54 endpoints), [API_SECURITY.md](./API_SECURITY.md).
- **Versioning Policy**: Breaking changes increment the URL major version (`/api/v2`). Additive fields in responses are non-breaking.

## 2. Execution Layer Matrix (Where Operations Live)

DEVQUEST avoids redundant proxy endpoints by routing each operation to the right layer:

| Operation Category | Execution Layer | Rationale |
| :--- | :--- | :--- |
| **Simple student reads** (own `step_completions`, `user_content_card_reads`, `user_achievements`) | **Next.js Server Components + `pg` (`app_user` + RLS)** | Direct parameterized SQL under `withUserContext()` + RLS with zero redundant client proxy |
| **Aggregated / gated reads** (domain details with unlock status, task workspace with versioned steps & prerequisites, leaderboards, admin queues) | **Next.js Server Components / `/api/v1` Route Handlers** | Server-side unlock calculation, clean DTOs, pagination, and caching |
| **Complex mutations & workflows** (task submission, CSV import, task publish + versioning, signed upload URLs, role grants) | **Next.js `/api/v1` Route Handlers + Service Layer** | Zod validation, idempotency checks, rate limiting, and audit logging |
| **Atomic multi-table invariants** (submission approval + XP ledger + First Blood + `user_stats` + notification) | **PostgreSQL `SECURITY DEFINER` RPC** | Single ACID transaction; eliminates race conditions and partial writes |
| **Scheduled / async background jobs** (weekly XP reset, competition auto-start/end) | **`node-cron` Background Worker** | Decoupled from user request latency |

## 3. Standard Envelopes

### Success Response
```json
{
  "data": {},
  "meta": {
    "request_id": "req_01J...",
    "pagination": { "page": 1, "limit": 20, "total": 124, "has_more": true }
  }
}
```

### Error Response
```json
{
  "error": {
    "code": "TASK_DEADLINE_PASSED",
    "message": "The submission deadline for this task has passed.",
    "details": [{ "field": "taskId", "issue": "deadline_at exceeded" }],
    "request_id": "req_01J..."
  }
}
```

## 4. Pagination, Filtering & Sorting

- **Pagination**: `page` (default `1`, min `1`) and `limit` (default `20`, max `50`) for offset lists; `cursor` + `limit` supported on `xp_ledger`, `notifications`, and `admin_audit_logs`.
- **Filtering & Sorting**: Whitelisted query parameters per resource (e.g., `?status=pending&domain_id=...&sort=-submitted_at`). Unknown sort fields return `400 VALIDATION_ERROR`.

## 5. Idempotency & Validation

- **Idempotency**: `POST /api/v1/tasks/{taskId}/submissions` and `POST /api/v1/admin/gamification/xp-adjustments` require an `Idempotency-Key` header (UUIDv4, max 128 chars), persisted in `submissions(user_id, idempotency_key)` and `xp_ledger(idempotency_key)`. Replays return the original `200`/`201` response without duplicate side effects.
- **Input Validation**: Every Route Handler parses `params`, `searchParams`, and JSON `body` through strict **Zod** schemas (`z.strictObject`), rejecting unknown keys and oversized payloads.

## 6. Logging & API Testing Strategy

- **Structured Request Logging**: Every `/api/v1` handler logs `{ request_id, method, path, user_id, status_code, duration_ms }` without logging tokens, passwords, or PII payloads.
- **Testing Strategy**:
  1. **Unit**: Zod schema & domain service tests in Vitest (mocked repository ports).
  2. **Contract**: OpenAPI 3.1 schema validation against `docs/openapi.yaml` in CI.
  3. **Integration**: Route Handler + Docker Compose PostgreSQL (`devquest_test`) tests verifying RLS, idempotency, and First Blood concurrency.
