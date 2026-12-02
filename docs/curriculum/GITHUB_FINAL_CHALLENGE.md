# Final GitHub Challenge (`T-4.2`): Simulated 2-Person Hackathon Sprint

- **DB Mapping**: Level 4 (`team-ops-and-ci`) | `slug: final-hackathon-sprint-challenge` | `task_type: project` | `evaluation_mode: manual` | `submission_format: url_and_notes` | `xp_reward: 250` | `first_blood_bonus_xp: 75` | `is_first_blood_eligible: true` | `difficulty: advanced` | **Est. Time**: 90–120 min
- **Prerequisites**: `T-4.1` (`required`).

---

## 1. Realistic Hackathon Scenario

You and a teammate (or you operating two distinct contributor roles/branches if solo-paired) have **2 hours** to ship a small, clean utility module (`devquest-sprint-app`, e.g., a CLI/TS/JS score-calculator or markdown formatter) from zero to a tagged demo release (`v0.1.0-demo`).

Your team must follow professional collaborative GitHub workflows from Issue creation to CI-verified merge—without breaking `main`, leaking secrets, or dropping teammate changes.

---

## 2. Repository & Workflow Requirements

1. **Repository Setup**:
   - Public GitHub repository with `README.md`, `.gitignore`, `.env.example`, and `.github/pull_request_template.md`.
   - Protected `main` workflow (all feature work via PRs—zero direct feature commits to `main`).
2. **Issue Tracking & Board**:
   - At least **4 scoped Issues** with labels and acceptance criteria on a **GitHub Project** Kanban board (`Todo`, `In Progress`, `In Review`, `Done`).
3. **Branching & Parallel Contributions**:
   - At least **2 separate feature branches** (`feat/...`) and **1 bugfix branch** (`fix/...`) merged via Pull Requests.
   - Conventional Commits across all PRs.
4. **Merge Conflict Resolution**:
   - At least **1 real merge conflict** (two branches editing the same file/function) resolved cleanly in a PR without losing either feature.
5. **Code Review**:
   - At least **2 PRs** with meaningful inline review comments and at least 1 follow-up fix commit addressing review feedback.
6. **CI Quality Gate**:
   - Passing `.github/workflows/ci.yml` on every merged PR (lint + automated test check).
7. **Demo Freeze Tag**:
   - Annotated Git tag `v0.1.0-demo` on `main` after all sprint PRs are merged.

---

## 3. Subtasks (`task_steps`)

1. Initialize repo with hygiene files, PR template, and CI workflow. *(Required)*
2. Create >= 4 Issues and link them to a public GitHub Project board. *(Required)*
3. Ship Feature 1 and Feature 2 on parallel `feat/*` branches via reviewed PRs (resolving >= 1 merge conflict). *(Required)*
4. Ship >= 1 `fix/*` PR with passing CI and peer/structured code review. *(Required)*
5. Tag `v0.1.0-demo` on `main` and verify Project board shows all sprint issues in `Done`. *(Required)*

---

## 4. Final Submission & Evaluation Rubric (100 Points, Pass >= 75)

- **Submission Format**: `url_and_notes`
  - `github_url`: Public repository URL (with `v0.1.0-demo` tag).
  - `submission_text`: Links to (a) GitHub Project board, (b) the PR with conflict resolution, (c) the PR with code review iteration, and (d) brief sprint retrospective (3–5 sentences).

| Criterion | Weight | Pass Standard |
| :--- | :--- | :--- |
| **Repo Hygiene & CI** | 20 pts | `.gitignore`, `README.md`, PR template, and green GitHub Actions CI on all merged PRs |
| **Issue & Board Discipline** | 15 pts | >= 4 well-scoped Issues linked to PRs (`Closes #...`) and moved to `Done` on Project board |
| **Branching & Commit Quality** | 20 pts | Clean `feat/*` and `fix/*` branches, Conventional Commits, no direct feature pushes to `main` |
| **Conflict Resolution** | 20 pts | Demonstrated conflict resolved cleanly with zero regressions or dropped code |
| **Code Review Quality** | 15 pts | Actionable inline review comments + follow-up fix commit before merge |
| **Release Readiness (`v0.1.0-demo`)** | 10 pts | Annotated tag on `main`, all tests passing, retrospective included |

- **Automatic Rejection Triggers**:
  - Secret/`.env` file committed in Git history.
  - Unresolved conflict markers (`<<<<<<<`) in `main`.
  - All work committed directly to `main` without Pull Requests.
