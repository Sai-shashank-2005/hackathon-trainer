# AGENTS.md — DEVQUEST Project Instructions

Repository: `hackathon-trainer` (DEVQUEST)
Stage: Environment & foundation prepared (do not scaffold app code or DB schemas unless explicitly requested).

## 1. Core Stack & Engineering Guardrails

- **Frontend / Full-Stack**: Next.js (App Router, Server Components by default, Client Components only for interactive islands), React 19, TypeScript (`strict: true`, no `any`).
- **Data & Auth**: Self-hosted PostgreSQL 17 (`pg` + `pg.Pool`, `node-pg-migrate`), **Better Auth** (`better-auth`, DB-backed `HttpOnly` sessions), MinIO/S3 presigned storage, and PostgreSQL Row-Level Security (RLS) via transaction-scoped `SET LOCAL app.current_user_id` under unprivileged `app_user` (`NOBYPASSRLS`). Never expose DB credentials, `AUTH_SECRET`, or S3 secrets to client bundles.
- **Security**: Validate and sanitize all untrusted inputs at boundaries (e.g., Zod schemas in Route Handlers); verify auth via Better Auth `auth.api.getSession()` + `requireActiveUser()` on the server (never trust client-supplied user IDs or unverified session claims).
- **UI/UX**: Accessible, semantic HTML (WCAG 2.2 AA), composable components, responsive layout, clean typography and spacing.
- **Testing & Quality**: Vitest for unit/integration tests, Playwright for E2E critical flows, TypeScript typecheck + lint + test gates before commit/PR.

## 2. Token Efficiency & Minimal Exploration Protocol

Minimize repeated codebase scans and context bloat:

1. **Query the graph first**: When the codebase has source files, use **GitNexus MCP** (`query`, `context`, `impact`, `trace`, `detect_changes`) before running broad `find` or recursive `grep` searches.
2. **Targeted reads only**: Locate exact symbols/lines first (`rg -n` or GitNexus `context`), then read only the relevant line range (`<150` lines). Never read entire large files or lockfiles unless required.
3. **Do not re-read unchanged files**: Rely on already-read snippets unless an edit or external command changed the file.
4. **Progressive skill loading**: Only read full `.agents/skills/<name>/SKILL.md` (and linked `references/`) when working in that specific domain. See [docs/AI_SKILLS.md](./docs/AI_SKILLS.md) for the skill routing table.
5. **Re-index after major changes**: Run `gitnexus analyze --index-only` after adding/refactoring modules so the knowledge graph stays current without altering `AGENTS.md`.
6. **Batch independent calls**: Group independent file reads and read-only checks into single turns.

## 3. Reference Documentation (Read On Demand)

- Architecture & system boundaries: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- Installed AI skills catalog & routing: [docs/AI_SKILLS.md](./docs/AI_SKILLS.md)
- Git workflow & quality gates: [docs/GIT_WORKFLOW.md](./docs/GIT_WORKFLOW.md)
