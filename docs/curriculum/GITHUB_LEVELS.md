# Collaborative Engineering / GitHub — Level Specifications

```text
Level 1: Repository Foundations & Clean Commits (always_open)
   │  (Complete T-1.1 & T-1.2)
   ▼
Level 2: Branching Workflows & Pull Requests (previous_level_completed)
   │  (Complete T-2.1 & T-2.2)
   ▼
Level 3: Merge Conflict Resolution & Code Review (previous_level_completed)
   │  (Complete T-3.1 & T-3.2)
   ▼
Level 4: Issues, Project Boards, CI & Hackathon Ops (previous_level_completed)
   └──▶ T-4.2: Final GitHub Hackathon Challenge
```

---

## Level 1: Repository Foundations & Clean Commits

- **DB Mapping**: `level_number: 1` | `slug: repo-foundations` | `unlock_rule: always_open` | `min_domain_xp: 0` | `status: published`
- **Description**: Establish rock-solid Git fundamentals, clean repository structure, secret hygiene, and atomic Conventional Commits.
- **Prerequisites**: DEVQUEST Orientation completed (`profiles.onboarding_completed_at IS NOT NULL`).
- **Learning Objectives**:
  1. Explain the three Git areas (Working Tree, Staging Area, Repository) and remote tracking.
  2. Configure `.gitignore` and `README.md` to prevent secret leaks and onboard teammates in <2 minutes.
  3. Author atomic commits following the Conventional Commits specification.
- **Expected Competencies**: Initialize repos cleanly, stage selectively (`git add -p`), write meaningful commit history.
- **Content Cards**: `CC-1.1`, `CC-1.2`, `CC-1.3` (see [GITHUB_CONTENT_CARDS.md](./GITHUB_CONTENT_CARDS.md)).
- **Practical Tasks**: `T-1.1` (50 XP), `T-1.2` (60 XP) (see [GITHUB_TASKS.md](./GITHUB_TASKS.md)).
- **Completion Requirements**: Both `T-1.1` and `T-1.2` reach `status = 'completed'`.

---

## Level 2: Branching Workflows & Pull Requests

- **DB Mapping**: `level_number: 2` | `slug: branching-and-prs` | `unlock_rule: previous_level_completed` | `status: published`
- **Description**: Move off `main` safely using feature branches, sync parallel team work without breaking history, and open high-signal Pull Requests.
- **Prerequisites**: Level 1 completed.
- **Learning Objectives**:
  1. Create scoped feature/fix branches (`feat/...`, `fix/...`) from an up-to-date `main`.
  2. Compare `git fetch` + `git merge` vs. `git rebase` and apply them safely on feature branches.
  3. Write structured Pull Requests with context, verification steps, and linked issues.
- **Expected Competencies**: Zero direct pushes to `main` during team work; clean branch syncs; review-ready PRs.
- **Content Cards**: `CC-2.1`, `CC-2.2`, `CC-2.3`.
- **Practical Tasks**: `T-2.1` (75 XP, First Blood +25 XP), `T-2.2` (80 XP).
- **Completion Requirements**: Both `T-2.1` and `T-2.2` reach `status = 'completed'`.

---

## Level 3: Merge Conflict Resolution & Code Review

- **DB Mapping**: `level_number: 3` | `slug: conflicts-and-reviews` | `unlock_rule: previous_level_completed` | `status: published`
- **Description**: Resolve overlapping edits confidently without losing teammate code, and conduct constructive, multi-axis code reviews.
- **Prerequisites**: Level 2 completed.
- **Learning Objectives**:
  1. Read Git conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`) and combine competing changes accurately.
  2. Verify conflict resolutions with diffs and local checks before committing/continuing rebase.
  3. Perform actionable code reviews covering correctness, security, readability, and edge cases.
- **Expected Competencies**: Calm conflict resolution; constructive PR review comments; clean feedback iteration.
- **Content Cards**: `CC-3.1`, `CC-3.2`, `CC-3.3`.
- **Practical Tasks**: `T-3.1` (100 XP, First Blood +35 XP), `T-3.2` (100 XP).
- **Completion Requirements**: Both `T-3.1` and `T-3.2` reach `status = 'completed'`.

---

## Level 4: Issues, Project Boards, GitHub Actions & Hackathon Ops

- **DB Mapping**: `level_number: 4` | `slug: team-ops-and-ci` | `unlock_rule: previous_level_completed` | `status: published`
- **Description**: Coordinate team execution with GitHub Issues and Projects, automate PR quality gates with GitHub Actions, and complete the simulated hackathon sprint.
- **Prerequisites**: Level 3 completed.
- **Learning Objectives**:
  1. Break a feature into actionable GitHub Issues with labels and a Kanban board (`GitHub Projects`).
  2. Author a GitHub Actions workflow that runs automated checks on every Pull Request.
  3. Execute an end-to-end collaborative sprint under simulated hackathon constraints.
- **Expected Competencies**: Full-lifecycle team workflow from issue creation to CI-verified merge.
- **Content Cards**: `CC-4.1`, `CC-4.2`, `CC-4.3`.
- **Practical Tasks**: `T-4.1` (120 XP, First Blood +40 XP) + **Final Challenge `T-4.2`** (250 XP, First Blood +75 XP).
- **Completion Requirements**: `T-4.1` and `T-4.2` completed -> unlocks Domain Completion Achievement!
