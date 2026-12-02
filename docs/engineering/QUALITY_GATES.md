# DEVQUEST — Security & Quality Gates

All gates derive from [SECURITY_ARCHITECTURE.md](../SECURITY_ARCHITECTURE.md) and [API_SECURITY.md](../API_SECURITY.md).

## 1. Mandatory Merge-Blocking Gates (PR Cannot Merge if Failed)

| Gate | Verification Mechanism | Acceptance Standard |
| :--- | :--- | :--- |
| **Type Safety** | `tsc --noEmit` | 0 TypeScript errors; no `any` in app/module code |
| **Lint & Format** | `eslint` + `prettier --check` | 0 lint errors; 0 formatting drift |
| **Unit & Integration Tests** | `vitest run` | 100% pass; critical gamification/auth modules covered |
| **OpenAPI Parity** | `openapi.yaml` validator script | Valid OpenAPI 3.1.0; matches `/api/v1` catalogue |
| **Secret Detection** | `.githooks/pre-commit` + `gitleaks` in CI | 0 secrets, `.env` files, or private keys in diff |
| **Dependency Vulnerabilities** | `npm audit --audit-level=high` | 0 unresolved `high`/`critical` runtime vulnerabilities |
| **Production Build** | `next build` | Clean build; 0 `DATABASE_URL` / `AUTH_SECRET` / S3 secret references in client bundles |
| **Auth / RLS / Security Tests** | Integration test suite | Verified: `getUser()`, `is_active_user()`, `domain_manager` scoping, zero client writes to `xp_ledger`/`user_stats`/`challenge_winners` |

## 2. OWASP Top 10 & API Security Verification Checklist

- **Broken Access Control (A01)**: Every `/api/v1` handler and RLS policy tested with unauthorized (`student` hitting `/admin/*`), cross-tenant (`domain_manager` hitting unassigned domain), and `suspended` user tokens.
- **Injection & SSRF (A03/A10)**: Strict Zod `z.strictObject` schemas; HTTPS-only `github.com` allowlist for task evidence; zero raw string-concatenated SQL.
- **XSS & CSRF (A03/A05)**: Safe MDX rendering (no raw `dangerouslySetInnerHTML` on untrusted student text), `HttpOnly`/`SameSite=Lax` cookies, `Origin` check on mutations, CSP/HSTS/nosniff headers.
- **Rate Limiting & Uploads (A04)**: `429 RATE_LIMITED` verified on submission/upload/CSV import endpoints; `POST /api/v1/uploads/sign` enforces MIME allowlist and `<= 10 MB` cap.
- **Audit Logging (A09)**: Admin mutations (roles, student status, XP adjustments, reviews) verified to emit `admin_audit_logs` rows.

## 3. Release-Blocking Gates (Before Production Deploy)

1. Pre-production security review completed (`security-and-hardening` skill).
2. Playwright E2E + `axe-core` accessibility scan passes with 0 critical/serious WCAG 2.2 AA violations.
3. First Blood concurrency test passes under simulated parallel load.
