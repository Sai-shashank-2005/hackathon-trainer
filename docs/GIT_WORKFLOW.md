# DEVQUEST Git Workflow & Quality Gates

## Branching Strategy

- `main`: Always deployable and protected.
- Feature/fix branches: `<type>/<short-kebab-description>`
  - `feat/<topic>` (new functionality)
  - `fix/<topic>` (bug fix)
  - `chore/<topic>` (tooling, config, dependencies)
  - `docs/<topic>` (documentation)
  - `refactor/<topic>` (internal restructuring)

## Commit Convention (Enforced)

Commits must follow **Conventional Commits** via `.githooks/commit-msg` and `.gitmessage`:

```text
<type>(<optional-scope>): <imperative subject <= 72 chars>
```

Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

## Local Git Hooks & Quality Gates

Local repository configuration sets `core.hooksPath = .githooks` and `commit.template = .gitmessage`:

- **`.githooks/pre-commit`**:
  1. Blocks accidental staging of `.env*` (except `.env.example`) and private keys (`*.pem`, `*.key`, `id_rsa`, `id_ed25519`).
  2. Rejects unresolved merge conflict markers.
  3. Automatically runs `npm run typecheck`, `npm run lint`, and `npm test -- --run` once defined in `package.json`.
- **`.githooks/commit-msg`**:
  1. Validates the commit subject against Conventional Commits format.

> New clones can re-activate local hooks and template anytime with:
> ```bash
> git config --local core.hooksPath .githooks
> git config --local commit.template .gitmessage
> git config --local pull.rebase true
> ```

## Code Review & Intelligence Workflow

1. Inspect symbol impact with GitNexus (`impact`, `detect_changes`) before opening a PR.
2. Run multi-axis review using `code-review-and-quality` and security check via `security-and-hardening` (and Supabase/Postgres checks when touching DB code).
3. Use `.github/pull_request_template.md` for every pull request.
