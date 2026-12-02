# DEVQUEST AI Skills Catalog

All project-scoped agent skills are installed from [skills.sh](https://skills.sh/) into `.agents/skills/` for Antigravity (`agy`) and pinned in [skills-lock.json](../skills-lock.json).

Antigravity loads skills via **progressive disclosure**: only each skill's `name` and `description` are injected into the context window initially; full `SKILL.md` instructions and `references/` are read on demand when working in that domain.

## 1. Installed Skills Summary (18 Skills)

| Domain | Skill Name | Source Repository | Pinned Commit | Security Scan (Gen / Socket / Snyk) | Local Path |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Next.js** | `nextjs-app-router-patterns` | `wshobson/agents` | `c96b5f6552db` | Safe / 0 alerts / Low Risk | [.agents/skills/nextjs-app-router-patterns](../.agents/skills/nextjs-app-router-patterns/SKILL.md) |
| **React** | `vercel-react-best-practices` | `vercel-labs/agent-skills` | `5a37a6329fba` | Safe / 0 alerts / Low Risk | [.agents/skills/vercel-react-best-practices](../.agents/skills/vercel-react-best-practices/SKILL.md) |
| **React** | `vercel-composition-patterns` | `vercel-labs/agent-skills` | `5a37a6329fba` | Safe / 0 alerts / Low Risk | [.agents/skills/vercel-composition-patterns](../.agents/skills/vercel-composition-patterns/SKILL.md) |
| **TypeScript** | `typescript-advanced-types` | `wshobson/agents` | `c96b5f6552db` | Safe / 0 alerts / Low Risk | [.agents/skills/typescript-advanced-types](../.agents/skills/typescript-advanced-types/SKILL.md) |
| **REST API Design** | `api-design-principles` | `wshobson/agents` | `c96b5f6552db` | Safe / 0 alerts / Low Risk | [.agents/skills/api-design-principles](../.agents/skills/api-design-principles/SKILL.md) |
| **REST API & Interfaces** | `api-and-interface-design` | `addyosmani/agent-skills` | `e997ac5b9a74` | Safe / 0 alerts / Low Risk | [.agents/skills/api-and-interface-design](../.agents/skills/api-and-interface-design/SKILL.md) |
| **OpenAPI 3.1** | `openapi-spec-generation` | `wshobson/agents` | `c96b5f6552db` | Safe / 0 alerts / Low Risk | [.agents/skills/openapi-spec-generation](../.agents/skills/openapi-spec-generation/SKILL.md) |
| **Backend Architecture** | `architecture-patterns` | `wshobson/agents` | `c96b5f6552db` | Safe / 0 alerts / Low Risk | [.agents/skills/architecture-patterns](../.agents/skills/architecture-patterns/SKILL.md) |
| **Supabase** | `supabase` | `supabase/agent-skills` | `c9be0e931b79` | Safe / 0 alerts / Med Risk (1 Snyk warn) | [.agents/skills/supabase](../.agents/skills/supabase/SKILL.md) |
| **PostgreSQL** | `supabase-postgres-best-practices` | `supabase/agent-skills` | `c9be0e931b79` | Safe / 0 alerts / Low Risk | [.agents/skills/supabase-postgres-best-practices](../.agents/skills/supabase-postgres-best-practices/SKILL.md) |
| **Database Architecture** | `postgresql-table-design` | `wshobson/agents` | `c96b5f6552db` | Safe / 0 alerts / Low Risk | [.agents/skills/postgresql-table-design](../.agents/skills/postgresql-table-design/SKILL.md) |
| **Security** | `security-and-hardening` | `addyosmani/agent-skills` | `e997ac5b9a74` | Safe / 0 alerts / Med Risk (1 Snyk warn) | [.agents/skills/security-and-hardening](../.agents/skills/security-and-hardening/SKILL.md) |
| **UI/UX** | `frontend-design` | `anthropics/skills` | `6e83444fface` | Safe / 0 alerts / Low Risk | [.agents/skills/frontend-design](../.agents/skills/frontend-design/SKILL.md) |
| **UI/UX** | `web-design-guidelines` | `vercel-labs/agent-skills` | `5a37a6329fba` | Safe / 0 alerts / Low Risk | [.agents/skills/web-design-guidelines](../.agents/skills/web-design-guidelines/SKILL.md) |
| **Testing (Unit/Int)** | `vitest` | `antfu/skills` | `0ecc25a6dcc8` | Safe / 0 alerts / Low Risk | [.agents/skills/vitest](../.agents/skills/vitest/SKILL.md) |
| **Testing (E2E)** | `webapp-testing` | `anthropics/skills` | `6e83444fface` | Safe / 1 Socket alert / Med Risk (inspected `scripts/with_server.py`: standard subprocess server launcher) | [.agents/skills/webapp-testing](../.agents/skills/webapp-testing/SKILL.md) |
| **Git Workflow** | `git-workflow-and-versioning` | `addyosmani/agent-skills` | `e997ac5b9a74` | Safe / 0 alerts / Low Risk | [.agents/skills/git-workflow-and-versioning](../.agents/skills/git-workflow-and-versioning/SKILL.md) |
| **Code Review** | `code-review-and-quality` | `addyosmani/agent-skills` | `e997ac5b9a74` | Safe / 0 alerts / Med Risk (2 Snyk warns) | [.agents/skills/code-review-and-quality](../.agents/skills/code-review-and-quality/SKILL.md) |

## 2. Skill Routing & Token-Efficiency Guide

- **Planning / Implementing Next.js Routes & Components**: Activate `nextjs-app-router-patterns`, `vercel-react-best-practices`, and `vercel-composition-patterns`.
- **Backend Module Boundaries & API Contracts**: Activate `architecture-patterns`, `api-design-principles`, `api-and-interface-design`, and `openapi-spec-generation`.
- **Type Modeling & Strict Contracts**: Activate `typescript-advanced-types`.
- **Database Schema, Migrations, Auth & RLS**: Activate `postgresql-table-design` + `supabase-postgres-best-practices` + `supabase` before authoring SQL or Supabase client code.
- **UI Creation & Accessibility Audits**: Activate `frontend-design` when designing UI and `web-design-guidelines` when reviewing accessibility/UX.
- **Security Hardening**: Activate `security-and-hardening` for auth, session handling, input validation, and secrets checks.
- **Testing**: Activate `vitest` for unit/integration suites and `webapp-testing` for Playwright browser verification.
- **Commits, Branches, PRs & Reviews**: Activate `git-workflow-and-versioning` and `code-review-and-quality` before committing or merging.

## 3. Maintenance Commands

```bash
# List project skills tracked for Antigravity
npx --yes skills ls

# Restore exact pinned versions from skills-lock.json
npx --yes skills install

# Check for upstream updates (review diffs before accepting)
npx --yes skills update -p
```
