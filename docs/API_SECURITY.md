# DEVQUEST — API Security Specification

## 1. Authentication & JWT Validation

- **Browser Sessions**: Managed by **Better Auth** (`better-auth`) using `HttpOnly`, `SameSite=Lax`, `Secure` cookies (`better-auth.session_token`) backed by `auth.sessions` in PostgreSQL.
- **Bearer / API Clients**: `Authorization: Bearer <session_token>` supported for API testing and CLI/automation.
- **Server Verification Rule**: Every `/api/v1` handler MUST resolve the session via `auth.api.getSession()` and `requireActiveUser()` (verifying active `auth.sessions` and `profiles.status === 'active'`). Never trust client-supplied `user_id` fields.
- **Account Status Gate**: Authenticated users whose `profiles.status` is `suspended` or `deactivated` receive `403 ACCOUNT_INACTIVE`.

## 2. Authorization & Role Enforcement

- Defense in depth:
  1. **Route Handler Guard**: Checks `user_roles` (and `domain_managers` for `domain_manager` scope) before invoking service logic.
  2. **PostgreSQL RLS**: Enforces identical ownership and role rules at the database layer via `withUserContext(userId)` (`SET LOCAL app.current_user_id`) under unprivileged `app_user` (`NOBYPASSRLS`).
  3. **Privileged Operations**: Admin provisioning (`auth_service` / `SECURITY DEFINER` RPCs) and migrations (`app_migrator`) are strictly server-only and never exposed to `NEXT_PUBLIC_*` or client bundles.

## 3. Input Validation, SSRF & Upload Hardening

- **Strict Zod Validation**: Enforce length caps, URL protocol allowlists (`https://` only, blocking `javascript:`, `file:`, private/loopback IPs for GitHub/resource URLs), and strict enum matching.
- **File Uploads**: Clients never upload directly via Next.js body. They request a short-lived signed upload URL (`POST /api/v1/uploads/sign`) after server-side MIME type (`image/png`, `image/jpeg`, `application/pdf`, `text/plain`, `application/zip`) and size (`<= 10 MB`) checks.

## 4. Rate Limiting

Applied at the Next.js Route Handler / edge middleware layer (in-memory sliding window for single-instance MVP, upgradeable to Upstash/Postgres token bucket if scaled horizontally):

| Endpoint Group | Limit | Key |
| :--- | :--- | :--- |
| Auth / Invite / Sign-up | 10 req / min | IP + Email |
| `POST /api/v1/tasks/{taskId}/submissions` | 10 req / min | `user_id` |
| `POST /api/v1/uploads/sign` | 15 req / min | `user_id` |
| `POST /api/v1/admin/students/import` | 5 req / hour | `user_id` |
| General `GET /api/v1/*` | 120 req / min | `user_id` or IP |

Exceeding limits returns `429 RATE_LIMITED` with `Retry-After` header.

## 5. CORS, CSRF & Security Headers

- **CORS**: Same-origin by default (`Access-Control-Allow-Origin` restricted to configured `NEXT_PUBLIC_APP_URL`); no wildcard `*` on authenticated routes.
- **CSRF**: Cookie-authenticated mutations require `SameSite=Lax` cookies, `Origin`/`Referer` host verification on state-changing `POST`/`PATCH`/`PUT`/`DELETE` requests, and custom JSON `Content-Type: application/json` (or `Idempotency-Key` header).
- **Security Headers**: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Content-Security-Policy`.
