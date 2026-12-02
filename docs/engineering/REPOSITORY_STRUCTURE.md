# DEVQUEST — Final Repository Structure

Modular monolith layout extending the existing `.agents/`, `.githooks/`, `.github/`, and `docs/` foundation.

```text
.
├── .agents/skills/              # Project-scoped AGY skills (18 skills, pinned in skills-lock.json)
├── .githooks/                   # Local pre-commit & commit-msg hooks
├── .github/
│   ├── pull_request_template.md # Standard PR & review checklist
│   └── workflows/               # (M0) ci.yml, deploy-preview.yml, deploy-prod.yml
├── docs/                        # Product, Architecture, Curriculum, Design & Engineering specs
├── scripts/                     # (M0–M2) Seed scripts, OpenAPI validator, load-test runner
├── src/
│   ├── app/
│   │   ├── (auth)/              # /login, /register, /invite, /forgot-password, /account-status
│   │   ├── (student)/           # /onboarding, /dashboard, /domains, /tasks, /leaderboard, /competitions, /notifications, /profile
│   │   ├── (admin)/admin/       # /admin/* (role-guarded Control Center)
│   │   ├── api/v1/              # 50 path segments / 54 REST Route Handlers matching docs/openapi.yaml
│   │   ├── layout.tsx           # Root layout, fonts, global skip link & toast provider
│   │   └── globals.css          # Tailwind CSS + design-tokens.css import
│   ├── components/
│   │   ├── ui/                  # 15 design-system primitives (Button, Modal, DataTable, ...)
│   │   ├── layout/              # AppShell, StudentSidebar, AdminSidebar, TopBar, MobileBottomNav
│   │   └── domain/              # DomainCard, TaskCard, ContentCard, XPIndicator, AchievementCard
│   ├── features/                # Client islands & UI hooks per domain (onboarding, tasks, submissions, admin, ...)
│   ├── modules/                 # Server-side modular monolith domain services (13 bounded modules)
│   │   ├── iam/
│   │   ├── students/
│   │   ├── cohorts/
│   │   ├── domains/
│   │   ├── content/
│   │   ├── tasks/
│   │   ├── progress/
│   │   ├── submissions/
│   │   ├── gamification/
│   │   ├── competitions/
│   │   ├── notifications/
│   │   ├── admin/
│   │   └── analytics/
│   ├── lib/
│   │   ├── supabase/            # client.ts, server.ts, admin.ts (service_role), middleware.ts
│   │   ├── api/                 # response envelopes, error mapper, rate limiter, idempotency helpers
│   │   ├── validation/          # Shared Zod schemas
│   │   ├── logger.ts            # Structured JSON request/audit logger
│   │   └── design-tokens.css    # Semantic & brand CSS variables
│   └── types/                   # Generated Supabase types + API DTOs
├── db/
│   ├── migrations/              # Ordered SQL migrations + RLS policies + RPC functions (node-pg-migrate)
│   ├── seed.sql                 # 8 domains (github published, 7 coming_soon) + orientation + GitHub curriculum
│   └── worker/                  # node-cron background jobs (weekly-xp-reset, competition-alerts)
├── tests/
│   ├── unit/                    # Vitest unit & component tests
│   ├── integration/             # API Route Handler & Supabase RLS/concurrency tests
│   ├── e2e/                     # Playwright critical user journeys & axe-core a11y checks
│   └── load/                    # First Blood & concurrent submission load scripts
├── AGENTS.md                    # Persistent AGY engineering & token-efficiency rules
├── GEMINI.md                    # Antigravity workspace directives
├── package.json                 # Next.js, React 19, TS, Tailwind, Vitest, Playwright, Zod, @supabase/ssr
├── tsconfig.json                # strict: true, noUncheckedIndexedAccess: true
└── vitest.config.ts / playwright.config.ts
```
