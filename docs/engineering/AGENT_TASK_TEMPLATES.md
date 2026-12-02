# DEVQUEST — Reusable AGY Task Templates

Use these standardized prompts when assigning tasks to AGY or subagents.

---

### 1. Feature Implementation Template
```text
Task: Implement [Feature Name] (Milestone [M#.#]).
Branch/Worktree: feat/[slug]
Canonical Specs: [Link relevant docs/* sections]
Skills to Load: [e.g., nextjs-app-router-patterns, supabase, vitest]
Boundaries:
- Touch only src/modules/[mod], src/features/[feat], src/app/api/v1/[path], and tests/.
- Do NOT alter docs/openapi.yaml or unrelated modules without stopping to confirm.
Acceptance Criteria:
- Zod validation + getUser() auth + RLS verified.
- Unit + integration tests pass; tsc --noEmit and lint pass.
```

### 2. Bug Fixing Template
```text
Task: Diagnose and fix [Bug Summary].
Reproduction: [Steps / failing test / error log]
Workflow:
1. Query GitNexus (`context`/`impact`) around the failing symbol.
2. Write a failing regression test first in tests/.
3. Apply the minimal root-cause fix.
4. Run full affected test suite + typecheck + lint.
```

### 3. Security Review Template
```text
Task: Security audit of [PR / Module / Endpoint].
Skills to Load: security-and-hardening, supabase-postgres-best-practices
Checklist:
- Verify supabase.auth.getUser() server-side, active status check, and RBAC/domain_manager scope.
- Verify RLS policies (no client writes to xp_ledger/user_stats/challenge_winners).
- Verify Zod strict input validation, SSRF URL allowlists, rate limits, and zero secret exposure.
Output: Severity-ranked findings (Critical/High/Medium/Low) with file:line references.
```

### 4. Code Review Template
```text
Task: Multi-axis code review of [Branch / Diff].
Skills to Load: code-review-and-quality
Check: Correctness, edge cases, duplication, TypeScript strictness (no `any`), error handling, test coverage, and adherence to SYSTEM_ARCHITECTURE.md.
Output: Blocking issues vs. non-blocking suggestions.
```

### 5. Testing Template
```text
Task: Add [Unit / Integration / E2E / RLS] tests for [Target].
Skills to Load: vitest (or webapp-testing)
Requirements:
- Cover happy path, unauthorized/forbidden access, invalid inputs, and concurrency/idempotency where applicable.
- Report exact command output and pass/fail counts.
```

### 6. Refactoring Template
```text
Task: Refactor [Module / Component] for [Goal] without changing external behavior.
Workflow:
1. Run GitNexus `impact` to map all callers.
2. Confirm existing tests pass before editing.
3. Refactor incrementally; re-run tests + tsc + lint; re-index GitNexus.
```

### 7. Documentation Update Template
```text
Task: Update [Canonical Doc(s)] to reflect [Approved Change].
Rules:
- Update only the canonical document; link rather than duplicate.
- If API changed, update both docs/openapi.yaml and docs/API_ENDPOINT_CATALOGUE.md and verify 1-to-1 parity.
```
