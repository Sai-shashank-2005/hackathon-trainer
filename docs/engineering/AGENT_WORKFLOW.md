# DEVQUEST — AGY AI Engineering Workflow

Defines how Antigravity (`agy`) operates safely, deterministically, and token-efficiently across DEVQUEST implementation.

## 1. Agent Task Boundaries & Contract Protection

- **Strict Scope**: An agent works on **one milestone slice** at a time inside its assigned branch/worktree.
- **Contract Lock**: Agents **must not** independently alter `docs/openapi.yaml`, `supabase/migrations/*`, `AGENTS.md`, or `SECURITY_ARCHITECTURE.md` while implementing a downstream feature unless the task explicitly authorizes a contract change and updates the canonical doc first.
- **Skill Activation**: Load only the relevant `.agents/skills/<name>/SKILL.md` for the current task (see [AI_SKILLS.md](../AI_SKILLS.md)).

## 2. Standard Execution Loop

```text
1. Read Scope & Graph: Query GitNexus MCP (context/impact) + targeted doc reads
2. Plan: Confirm files to touch; flag any contract/schema discrepancy before coding
3. Implement: Small, atomic edits following AGENTS.md & design tokens
4. Verify Locally: tsc --noEmit + lint + vitest + (playwright if UI)
5. Review: Self-review with `code-review-and-quality` & `security-and-hardening`
6. Re-index & Commit: `gitnexus analyze --index-only` (if modules added) + Conventional Commit
```

## 3. Documentation Synchronization Rule

- If an implementation reveals a necessary API, schema, or UX change:
  1. **Stop** feature coding on that discrepancy.
  2. Document the proposed change in the canonical doc (`DATABASE_DESIGN.md`, `openapi.yaml`, or `PAGE_INVENTORY.md`) + an ADR if architectural.
  3. Re-validate `openapi.yaml` <-> `API_ENDPOINT_CATALOGUE.md` parity before merging.
