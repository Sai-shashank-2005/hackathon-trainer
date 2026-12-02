# Collaborative Engineering / GitHub — Practical Tasks (`T-1.1` to `T-4.1`)

> Note: Task `T-4.2` (Final Hackathon Challenge) is specified in full in [GITHUB_FINAL_CHALLENGE.md](./GITHUB_FINAL_CHALLENGE.md).

---

## T-1.1: Initialize & Harden a Team Starter Repository

- **DB Mapping**: Level 1 (`repo-foundations`) | `slug: init-harden-starter-repo` | `task_type: github_task` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 50` | `is_first_blood_eligible: false` | `difficulty: beginner` | **Est. Time**: 25 min
- **Problem Statement**: A new hackathon team often wastes the first hour fixing broken local setups or leaking `.env` keys into public Git history.
- **Scenario**: You are the first engineer on a 3-person team starting a new project (`devquest-starter`).
- **Objective**: Create a clean, public GitHub repository with proper `.gitignore`, `.env.example`, and an onboarding-ready `README.md`.
- **Requirements**:
  1. Public GitHub repository with `main` as default branch.
  2. `.gitignore` ignores `.env`, `.env.*` (except `.env.example`), `node_modules/`, `.next/`, `dist/`, `.DS_Store`.
  3. `.env.example` documents at least 2 placeholder keys (no real secrets).
  4. `README.md` includes Purpose, Tech Stack, Prerequisites, and Local Setup steps.
- **Detailed Instructions**:
  1. Create a new public repo on GitHub (`devquest-starter`), clone it locally.
  2. Add `.gitignore`, `.env.example`, and `README.md`.
  3. Create a local `.env` file with dummy values and verify `git status` does **not** list `.env`.
  4. Stage and commit using Conventional Commits (`chore(repo): initialize gitignore, env template, and README`) and push to `origin main`.
- **Subtasks (`task_steps`)**:
  1. Create public GitHub repo and clone locally. *(Required)*
  2. Configure `.gitignore` and verify `.env` is ignored via `git check-ignore -v .env`. *(Required)*
  3. Create `.env.example` and structured `README.md`. *(Required)*
  4. Commit with Conventional Commits and push to `main`. *(Required)*
- **Expected Deliverables & Submission Format**: Public GitHub repository URL (`github_url`) + brief notes confirming `git check-ignore -v .env` output (`submission_text`).
- **Evaluation Criteria & Verification**: Manual review of repo files, commit history, and absence of `.env` in `git ls-files`.
- **Hints**: Create `.gitignore` *before* staging anything; use `git check-ignore -v .env` to confirm.
- **Common Failure Cases**: Committing `.env` and deleting it in a second commit (still in history); empty `README.md`.

---

## T-1.2: Refactor Mixed Work into Atomic Conventional Commits

- **DB Mapping**: Level 1 (`repo-foundations`) | `slug: atomic-conventional-commits-task` | `task_type: github_task` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 60` | `is_first_blood_eligible: false` | `difficulty: beginner` | **Est. Time**: 30 min
- **Prerequisites**: `T-1.1` (`required`).
- **Problem Statement**: Dumping 3 unrelated changes into a `"wip"` commit makes code review and rollback impossible.
- **Scenario**: You made documentation, config, and feature edits simultaneously in `devquest-starter`.
- **Objective**: Separate those edits into 3 clean, atomic Conventional Commits using selective staging.
- **Requirements**:
  1. Exactly 3 distinct commits on a branch or repo: one `docs(...)`, one `feat(...)`, one `test(...)` or `chore(...)`.
  2. Each commit touches only files belonging to that logical change.
  3. All commit subjects are imperative and `<= 72` chars.
- **Detailed Instructions**:
  1. Make edits to `README.md` (docs), `src/hello.ts` (or `hello.js` feature), and `hello.test.js` (or `NOTES.md` chore).
  2. Use `git add <file>` or `git add -p` to stage and commit each logical change separately.
  3. Run `git log --stat -n 3` to verify each commit contains only its scoped files, then push.
- **Subtasks (`task_steps`)**:
  1. Prepare 3 distinct file changes in working tree. *(Required)*
  2. Stage and commit change 1 (`docs: ...`). *(Required)*
  3. Stage and commit change 2 (`feat: ...`). *(Required)*
  4. Stage and commit change 3 (`test:` or `chore:`). *(Required)*
- **Expected Deliverables & Submission Format**: GitHub repository/branch URL (`github_url`) + paste `git log --oneline -n 3` (`submission_text`).
- **Evaluation Criteria & Verification**: Manual inspection of the 3 commit diffs on GitHub.
- **Hints**: Use `git diff --staged` before every `git commit`.
- **Common Failure Cases**: Mixed files in one commit; past-tense messages (`"added feature"`).

---

## T-2.1: Feature Branch & Structured Pull Request Workflow

- **DB Mapping**: Level 2 (`branching-and-prs`) | `slug: feature-branch-pr-workflow` | `task_type: github_task` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 75` | `first_blood_bonus_xp: 25` | `is_first_blood_eligible: true` | `difficulty: beginner` | **Est. Time**: 30 min
- **Prerequisites**: `T-1.2` (`required`).
- **Problem Statement**: Pushing directly to `main` breaks teammates' builds and skips review.
- **Scenario**: Your team needs a new feature (`feat/add-contributing-guide`) delivered via Pull Request linked to an Issue.
- **Objective**: Create an Issue, branch from `main`, implement the change, and open a structured Pull Request.
- **Requirements**:
  1. An open/closed GitHub Issue describing the task.
  2. Feature branch named `feat/<topic>` branched from `main`.
  3. Pull Request with Summary, `Closes #<issue_number>`, and Verification checklist.
- **Detailed Instructions**:
  1. Open Issue #1 on your repo (`docs: add CONTRIBUTING.md`).
  2. Locally: `git switch main && git pull && git switch -c feat/contributing-guide`.
  3. Add `CONTRIBUTING.md` explaining branch naming and PR checklist, commit, and push branch.
  4. Open a PR targeting `main` with `Closes #1` in the description.
- **Subtasks (`task_steps`)**:
  1. Create GitHub Issue #1. *(Required)*
  2. Create `feat/contributing-guide` branch from `main`. *(Required)*
  3. Commit `CONTRIBUTING.md` and push branch. *(Required)*
  4. Open structured PR with `Closes #1`. *(Required)*
- **Expected Deliverables & Submission Format**: Pull Request URL (`github_url`) + short summary (`submission_text`).
- **Evaluation Criteria & Verification**: Manual inspection of PR diff, branch origin, and linked issue.
- **Hints**: Check the `Files changed` tab before submitting your PR URL.
- **Common Failure Cases**: Opening PR against wrong base branch; missing `Closes #...`.

---

## T-2.2: Branch Sync & Clean PR Update Under Parallel Changes

- **DB Mapping**: Level 2 (`branching-and-prs`) | `slug: branch-sync-parallel-changes` | `task_type: github_task` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 80` | `is_first_blood_eligible: false` | `difficulty: intermediate` | **Est. Time**: 35 min
- **Prerequisites**: `T-2.1` (`required`).
- **Problem Statement**: While you work on a feature branch, `main` moves ahead. Failing to sync causes stale PRs and surprises.
- **Scenario**: `main` received a new commit (`docs: add license`) while your branch `feat/setup-script` has 2 local commits.
- **Objective**: Sync `feat/setup-script` onto the latest `origin/main` cleanly using `git fetch` + `git rebase` (or `git merge`) without losing commits.
- **Requirements**:
  1. `main` has at least 1 commit created after `feat/setup-script` branched off.
  2. `feat/setup-script` is synced with `origin/main` and pushed cleanly (`--force-with-lease` if rebased).
  3. Open PR shows *"This branch has no conflicts with the base branch"* and contains both `main`'s update and your feature commits.
- **Detailed Instructions**:
  1. Branch `feat/setup-script` from `main` and make 2 commits.
  2. Switch to `main`, add a non-conflicting commit (e.g., `LICENSE`), and push `main`.
  3. Switch to `feat/setup-script`, run `git fetch origin && git rebase origin/main`, and push with `git push --force-with-lease`.
  4. Open a PR for `feat/setup-script` -> `main`.
- **Subtasks (`task_steps`)**:
  1. Create `feat/setup-script` with 2 commits. *(Required)*
  2. Advance `main` with a separate commit. *(Required)*
  3. Rebase `feat/setup-script` onto `origin/main` and push with `--force-with-lease`. *(Required)*
  4. Open PR and verify clean diff. *(Required)*
- **Expected Deliverables & Submission Format**: PR URL (`github_url`) + `git log --oneline --graph -n 6` output (`submission_text`).
- **Evaluation Criteria & Verification**: Manual inspection of PR commit graph and clean diff.
- **Hints**: Never run `git rebase` on `main`; only rebase your own unshared feature branch.
- **Common Failure Cases**: Rebasing in the wrong direction; accidentally duplicating commits via `git pull` after rebase.

---

## T-3.1: Resolve a Multi-File Merge Conflict Without Regressions

- **DB Mapping**: Level 3 (`conflicts-and-reviews`) | `slug: resolve-multifile-merge-conflict` | `task_type: github_task` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 100` | `first_blood_bonus_xp: 35` | `is_first_blood_eligible: true` | `difficulty: intermediate` | **Est. Time**: 40 min
- **Prerequisites**: `T-2.2` (`required`).
- **Problem Statement**: Blindly clicking "Accept Incoming" or "Accept Current" during a merge conflict silently deletes a teammate's work.
- **Scenario**: Two branches (`feat/team-a` and `feat/team-b`) both modified `config.json` and `README.md` on overlapping lines.
- **Objective**: Merge `feat/team-a` into `main`, then merge `main` into `feat/team-b` and resolve **both** conflicts so **both** teams' additions are preserved.
- **Requirements**:
  1. Intentional overlapping edits on 2 files across two branches.
  2. Both sets of changes preserved in the final resolved files on `feat/team-b`.
  3. Zero leftover conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`).
  4. PR opened from `feat/team-b` -> `main` with no remaining conflicts.
- **Detailed Instructions**:
  1. From `main` (containing `config.json` and `README.md`), create `feat/team-a` and edit lines 1–5 of both files; merge `feat/team-a` into `main`.
  2. From the original base commit, create `feat/team-b` and edit the same lines differently; push `feat/team-b`.
  3. On `feat/team-b`, run `git merge origin/main`, resolve both files by combining Team A and Team B entries, verify with `git diff`, commit the merge, and open a PR.
- **Subtasks (`task_steps`)**:
  1. Create conflicting edits across `feat/team-a` and `feat/team-b`. *(Required)*
  2. Merge `feat/team-a` into `main`. *(Required)*
  3. Merge `origin/main` into `feat/team-b` and resolve both files preserving all additions. *(Required)*
  4. Verify zero conflict markers and open PR. *(Required)*
- **Expected Deliverables & Submission Format**: PR URL (`github_url`) + explanation of how each conflict was resolved (`submission_text`).
- **Evaluation Criteria & Verification**: Manual inspection of merge commit, final file contents, and absence of dropped changes.
- **Hints**: Search for `<<<<<<<` across the repo before committing.
- **Common Failure Cases**: Dropping Team A's lines; leaving syntax errors in `config.json`.

---

## T-3.2: Peer Code Review & Feedback Iteration Cycle

- **DB Mapping**: Level 3 (`conflicts-and-reviews`) | `slug: peer-code-review-iteration` | `task_type: github_task` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 100` | `is_first_blood_eligible: false` | `difficulty: intermediate` | **Est. Time**: 40 min
- **Prerequisites**: `T-3.1` (`required`).
- **Problem Statement**: Rubber-stamp `"LGTM"` reviews let bugs, missing validation, and leaked debug logs reach `main`.
- **Scenario**: You are paired with a peer (or a seeded review PR with 3 intentional issues: missing null check, hardcoded secret/debug log, unclear naming).
- **Objective**: Conduct a multi-axis PR review with >= 3 constructive inline comments, and iterate on review feedback on your own PR.
- **Requirements**:
  1. At least 3 specific, actionable inline review comments on a teammate's/target PR (covering correctness, security, and maintainability).
  2. At least 1 follow-up fix commit on your own PR addressing received review feedback, with resolved threads.
- **Detailed Instructions**:
  1. Review a peer's PR (or the cohort practice PR) using GitHub's **Start a review** workflow; leave >= 3 constructive line comments (use at least 1 `suggestion` block).
  2. On your own PR, receive feedback (from a peer or self-audit checklist), push a fix commit (`fix(review): ...`), reply with the commit SHA, and resolve threads.
- **Subtasks (`task_steps`)**:
  1. Submit a multi-axis GitHub PR review with >= 3 inline comments. *(Required)*
  2. Push follow-up fix commit(s) on your own PR. *(Required)*
  3. Reply to review comments and resolve threads. *(Required)*
- **Expected Deliverables & Submission Format**: Reviewed PR URL (`github_url`) + link to your follow-up fix commit in notes (`submission_text`).
- **Evaluation Criteria & Verification**: Manual inspection of comment quality (specific, respectful, technically accurate) and fix commit.
- **Hints**: Label minor style preferences `[nit]` to distinguish blockers from suggestions.
- **Common Failure Cases**: Leaving only `"looks good"`; force-pushing mid-review and wiping thread context.

---

## T-4.1: Issue Tracking, Kanban Board & PR CI Workflow

- **DB Mapping**: Level 4 (`team-ops-and-ci`) | `slug: issues-board-and-ci-workflow` | `task_type: github_task` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 120` | `first_blood_bonus_xp: 40` | `is_first_blood_eligible: true` | `difficulty: intermediate` | **Est. Time**: 45 min
- **Prerequisites**: `T-3.2` (`required`).
- **Problem Statement**: Without automated PR checks and visible task ownership, hackathon teams merge broken code and duplicate work.
- **Scenario**: Prepare your team repository for a sprint with GitHub Issues, a GitHub Projects board, and a GitHub Actions CI gate.
- **Objective**: Create 3 scoped Issues on a GitHub Project board and configure `.github/workflows/ci.yml` that runs automatically on every PR.
- **Requirements**:
  1. 3 labeled Issues with acceptance criteria checkboxes, linked to a public GitHub Project Kanban board.
  2. `.github/workflows/ci.yml` triggered on `pull_request` and `push` to `main`.
  3. At least 1 merged PR showing a green passing GitHub Actions check.
- **Detailed Instructions**:
  1. Create 3 Issues (`feat`, `test`, `docs`) and add them to a GitHub Project board (`Todo`, `In Progress`, `Done`).
  2. On a branch `ci/add-pr-checks`, add `.github/workflows/ci.yml` (e.g., Node/Python lint + test check) and a minimal test script.
  3. Open a PR, verify GitHub Actions runs and passes (green check), and merge it (closing the linked Issue).
- **Subtasks (`task_steps`)**:
  1. Create 3 labeled Issues with acceptance criteria. *(Required)*
  2. Organize Issues on a GitHub Project Kanban board. *(Required)*
  3. Add `.github/workflows/ci.yml` on a feature branch and open PR. *(Required)*
  4. Verify green CI run on the PR and merge. *(Required)*
- **Expected Deliverables & Submission Format**: PR URL (`github_url`) + GitHub Project board URL & Actions run URL in notes (`submission_text`).
- **Evaluation Criteria & Verification**: Manual inspection of `.github/workflows/ci.yml`, green Actions check on PR, and Project board state.
- **Hints**: Use `npm ci` in CI and pin `actions/checkout@v4`.
- **Common Failure Cases**: Private Project board (reviewers cannot view); CI trigger missing `pull_request`.
