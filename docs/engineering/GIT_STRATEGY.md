# DEVQUEST — Git Branching, Worktree & Release Strategy

Extends [GIT_WORKFLOW.md](../GIT_WORKFLOW.md) and `.githooks/` with multi-agent and parallel-worktree guardrails.

## 1. Branch Model

| Branch | Purpose | Protection Rules |
| :--- | :--- | :--- |
| `main` | Production-ready release branch | Protected: PR required, >= 1 review, all CI gates green, no force-push, linear/squash history |
| `develop` *(optional)* | Integration branch if parallel sprints overlap | PR required, CI green; merged to `main` via release PR |
| `feat/<milestone>-<topic>` | New feature or milestone increment | Branched from `main` (or `develop`); deleted after merge |
| `fix/<topic>` | Bug fix | Branched from `main`; requires regression test |
| `chore/<topic>` / `docs/<topic>` | Tooling, deps, docs | Branched from `main` |

## 2. Commit & PR Standards

- **Commits**: Enforced by `.githooks/commit-msg` (`<type>(<scope>): <imperative subject <= 72 chars>`).
- **Pull Requests**: Must use `.github/pull_request_template.md`, stay scoped (`< 500` changed lines where practical), link milestone/issue, and list exact verification commands run.

## 3. Git Worktree Strategy for Parallel Tasks

When running parallel workstreams (e.g., UI component work alongside backend RPC work), isolate each stream in its own worktree rather than switching branches in one working tree:

```bash
git worktree add ../devquest-wt-auth -b feat/m1-auth-rls
git worktree add ../devquest-wt-ui   -b feat/m1-design-system
# Cleanup after merge:
git worktree remove ../devquest-wt-auth
```

- **Conflict-Prevention Rule**: Never assign two parallel branches/worktrees to edit the same module (`src/modules/*`), migration sequence, or `docs/openapi.yaml` simultaneously. Shared contracts (`openapi.yaml`, `supabase/migrations/`, `src/types/`) are owned by one sequential task at a time.

## 4. Rollback & Recovery Strategy

- **Unmerged / Local**: `git revert` or `git reset` on feature branch; never force-push `main`.
- **Merged Bad Commit on `main`**: `git revert -m 1 <merge_sha>` via fast-track hotfix PR + CI verification.
- **Database Migration Rollback**: Every forward migration pairs with tested compensating down-SQL or forward-fix migration (never edit already-applied migrations in shared/prod environments).
