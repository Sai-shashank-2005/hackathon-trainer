# DEVQUEST Architecture Blueprint

> **Status**: Environment preparation phase. No application features, frontend code, or database schemas have been implemented yet.

## 1. System Overview

DEVQUEST is planned as a full-stack web application built on **Next.js (App Router) + React + TypeScript** backed by **Self-Hosted PostgreSQL 17, Better Auth, MinIO/S3 Storage, SSE (`LISTEN/NOTIFY`), and `node-cron`**.

```text
Browser / Client Islands
   │  (HTTPS, SSR cookies via @supabase/ssr)
   ▼
Next.js App Router (Server Components, Server Actions, Route Handlers)
   │  (Typed queries, Zod validation, server-verified auth.getUser())
   ▼
Supabase / PostgreSQL (Schema, Constraints, Indexes, RLS Policies)
```

## 2. Target Repository Layout (Planned)

When application scaffolding begins, organize code cleanly by concern to keep GitNexus indexing and agent exploration crisp:

```text
.
├── .agents/skills/          # Project-scoped AGY skills (installed via skills.sh)
├── .githooks/               # Local Git quality & commit-msg hooks
├── .github/                 # PR templates & CI workflows
├── docs/                    # Architecture, AI skills, Git workflow docs
├── src/                     # (Future) Application source
│   ├── app/                 # Next.js App Router routes, layouts, loading/error states
│   ├── components/          # Composable UI primitives & feature components
│   ├── features/            # Domain modules (co-located logic, actions, types)
│   ├── lib/                 # Shared utilities (supabase clients, env, validation)
│   └── types/               # Shared TypeScript & generated DB types
├── supabase/                # (Future) Migrations, seed data, RLS tests
├── tests/                   # (Future) Unit/integration (Vitest) & E2E (Playwright)
├── AGENTS.md                # Persistent engineering & token-efficiency rules
└── GEMINI.md                # Antigravity-specific workspace directives
```

## 3. Architectural Principles

### Rendering & State Boundaries
- Default to **React Server Components (RSC)** for data fetching and initial rendering.
- Keep `"use client"` boundaries as deep in the component tree as possible for interactive controls.
- Use **Server Actions** or **Route Handlers** for mutations with explicit input validation (Zod) and server-side auth checks.
- Avoid client-side fetch waterfalls; compose parallel server queries or Suspense boundaries.

### Database & Security Boundaries
- Treat PostgreSQL as the source of truth for integrity: `NOT NULL`, `CHECK`, foreign keys, unique constraints, and targeted indexes.
- Enforce **Row-Level Security (RLS)** on all public-schema tables; test policies positively (authorized access) and negatively (cross-tenant/unauthorized denial).
- Generate TypeScript types from the database schema so compile-time contracts stay aligned.
- Never expose `DATABASE_URL`, `AUTH_DATABASE_URL`, `AUTH_SECRET`, or S3 secrets to browser code or `NEXT_PUBLIC_*` variables.

### Codebase Intelligence (GitNexus)
- Repository indexing is managed via `gitnexus analyze --index-only` (skipping `.agents/` via `.gitnexusignore` so graph nodes stay focused on source code).
- During feature work, agents query the GitNexus MCP server (`query`, `context`, `impact`, `detect_changes`) before making cross-module edits to avoid redundant file reads and missed callers.

### Quality & Testing Strategy
- **Static checks**: TypeScript (`tsc --noEmit`), ESLint, Prettier/formatting.
- **Unit & Integration**: Vitest for domain logic, validators, and server utilities.
- **Browser / E2E**: Playwright for critical user journeys, auth flows, and accessibility checks.
- **Review Gates**: Automated pre-commit checks + multi-axis code & security review (`code-review-and-quality`, `security-and-hardening`) before merging.
