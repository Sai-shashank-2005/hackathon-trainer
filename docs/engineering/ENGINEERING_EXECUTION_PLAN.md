# DEVQUEST — Engineering Execution Plan

> **Phase 5 Blueprint**: Translates Phase 2–4 specs into executable engineering rules without altering approved architecture.

## 1. Consistency & Gap Check Across Phases 1–4

- **Source of Truth**: [SYSTEM_ARCHITECTURE.md](../SYSTEM_ARCHITECTURE.md), [DATABASE_DESIGN.md](../DATABASE_DESIGN.md), [openapi.yaml](../openapi.yaml), [SECURITY_ARCHITECTURE.md](../SECURITY_ARCHITECTURE.md), [DEVQUEST_ORIENTATION.md](../curriculum/DEVQUEST_ORIENTATION.md), and [FRONTEND_IMPLEMENTATION_GUIDE.md](../design/FRONTEND_IMPLEMENTATION_GUIDE.md).
- **Pending Approvals Carried Forward**:
  1. Orientation columns (`profiles.onboarding_completed_at`, `domains.is_onboarding`) proposed in Phase 3.
  2. GitHub task verification mode (`manual` MVP vs. optional post-MVP GitHub API pre-check).
  3. Weekly leaderboard reset timezone (`Monday 00:00 UTC` vs. local cohort timezone).
  4. Final brand palette sign-off (`#1C294B`, `#F7F1E7`, `#C85A00` / `#F58C2C`).

## 2. Implementation Architecture Rules

### Layering & Business Logic Placement
```text
Next.js UI (RSC / Client Islands) ──▶ /api/v1 Route Handlers (Zod + Auth + Rate Limit)
                                         │
                                         ▼
                                   src/modules/<domain>/ (Pure TS Services & Ports)
                                         │
                                         ▼
                                   Supabase Client / Postgres RPC (ACID + RLS)
```

1. **Where Business Logic Belongs**:
   - **Never in React Client Components** or raw SQL strings inside Route Handlers.
   - Route Handlers (`src/app/api/v1/**`) only parse/validate (Zod), verify identity (`supabase.auth.getUser()`), enforce rate limits, and call `src/modules/<domain>/service.ts`.
   - Domain invariants (`evaluate_submission`, XP ledger, First Blood, prerequisite DAG checks) live in PostgreSQL functions (`SECURITY DEFINER`) + `src/modules/<domain>/`.
2. **Inter-Module Communication**:
   - Modules communicate through exported service functions (`src/modules/<name>/index.ts`), never by importing another module's internal repository/queries.
3. **Validation & Error Handling**:
   - Shared Zod schemas in `src/lib/validation/` power both client form validation and server API validation.
   - Typed `AppError` hierarchy (`UnauthorizedError`, `ForbiddenError`, `ValidationError`, `ConflictError`, `RateLimitError`, `NotFoundError`) maps deterministically to HTTP status codes and `{ error: { code, message, details, request_id } }`.
4. **Auth & Authorization Integration**:
   - `src/lib/supabase/middleware.ts` refreshes SSR session cookies and enforces `/login` & `/account-status` redirects.
   - Every `/api/v1` route calls `requireActiveUser()` (verifying `getUser()` + `profiles.status === 'active'`) and `requireRole(...)` / `requireDomainManager(domainId)`.
5. **State, Data Fetching & Caching**:
   - **Server State**: React Server Components fetch initial data directly; client islands use lightweight local state + `router.refresh()` or targeted `fetch('/api/v1/...')`. No Redux/Zustand needed in MVP.
   - **Caching**: `no-store` for personalized/user-scoped routes (`/dashboard`, `/tasks/*`, `/admin/*`); short `revalidate: 30` or dynamic reads for public/semi-static `/domains`.
6. **File & Media Handling**:
   - Evidence attachments use signed URLs (`POST /api/v1/uploads/sign` -> private `submission-evidence` bucket); domain cover images go to `domain-assets`.
7. **Logging & Observability**:
   - Structured JSON logger (`src/lib/logger.ts`) emitting `{ timestamp, level, request_id, user_id, method, path, status, duration_ms }` (redacting `authorization`, `cookie`, and tokens).
