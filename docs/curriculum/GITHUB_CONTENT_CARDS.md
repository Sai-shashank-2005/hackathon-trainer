# Collaborative Engineering / GitHub — Content Cards

All 12 cards below map directly to `content_cards` (`status: published`) and are self-contained so students can study and apply them independently.

---

## Level 1 Cards

### CC-1.1: The Git Mental Model — Working Tree, Staging, Commits & Remotes
- **DB Mapping**: `slug: git-mental-model` | `card_type: explanation` | `estimated_minutes: 12` | `sort_order: 1`
- **Description**: Understand how Git stores snapshots across local and remote states so you never lose work.
- **Learning Objectives**: Distinguish Working Tree, Staging Area (`index`), Local Repository (`.git`), and Remote (`origin`).
- **Main Content**:
  Git does not store diffs; it stores **immutable snapshots** (commits) linked by parent pointers.
  1. **Working Tree**: Files currently on disk you are editing.
  2. **Staging Area (Index)**: A curated draft of your next commit (`git add`).
  3. **Local Repository**: Your committed history (`git commit`), safe on your machine.
  4. **Remote (`origin`)**: The shared GitHub repository (`git push` / `git fetch`).
- **Practical Example & Commands**:
  ```bash
  git status                  # Inspect Working Tree vs Staging Area
  git diff                    # Unstaged changes
  git diff --staged           # Staged changes about to be committed
  git add -p                  # Stage specific hunks interactively
  git commit -m "feat(auth): add login form validation"
  git log --oneline --graph -n 10
  ```
- **Demonstration**: Edit two unrelated files (`README.md` and `app.ts`), stage only `README.md` (`git add README.md`), inspect `git status` and `git diff --staged`, commit, then verify `app.ts` remains cleanly in the working tree.
- **Common Mistakes**: Running `git add .` blindly without checking `git status`; confusing `git commit` (local) with `git push` (remote).
- **Best Practices**: Run `git status` and `git diff --staged` before every commit; treat `git add -p` as your default when multiple concerns changed.
- **Additional Resources**: [Pro Git — Recording Changes](https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository)

---

### CC-1.2: Repository Hygiene — READMEs, `.gitignore`, and Protecting Secrets
- **DB Mapping**: `slug: repo-hygiene-secrets` | `card_type: tutorial` | `estimated_minutes: 10` | `sort_order: 2`
- **Description**: Prevent secret leaks, dependency bloat, and teammate onboarding friction from minute one.
- **Learning Objectives**: Write a 60-second-setup `README.md`, configure `.gitignore`, and keep secrets out of Git history.
- **Main Content**:
  In hackathons, committing `.env` or `node_modules/` wastes hours and leaks API keys permanently in Git history (deleting a file in a later commit does **not** remove it from earlier commits).
  - **`.gitignore`**: Must exclude `.env`, `.env.local`, `node_modules/`, `.next/`, `dist/`, `.DS_Store`, and local logs. Commit `.env.example` with placeholder keys instead.
  - **`README.md`**: Include Project Purpose, Tech Stack, Prerequisites, Local Setup Commands, and Environment Variables table.
- **Practical Example & Commands**:
  ```bash
  # Check if a file is ignored and why
  git check-ignore -v .env
  # Untrack an accidentally committed .env without deleting it locally
  git rm --cached .env
  ```
- **Demonstration**: Create `.env` with `API_KEY=secret` and `.env.example` with `API_KEY=your_key_here`. Add `.env` to `.gitignore`, run `git status`, and verify `.env` is invisible while `.env.example` is tracked.
- **Common Mistakes**: Committing `.env` first and adding it to `.gitignore` later (Git still tracks already-committed files until `git rm --cached`).
- **Best Practices**: Create `.gitignore` in the **very first commit**; enable GitHub Secret Scanning / Push Protection on public repos.
- **Additional Resources**: [GitHub `.gitignore` Templates](https://github.com/github/gitignore)

---

### CC-1.3: Atomic Commits & Conventional Commit Messages
- **DB Mapping**: `slug: atomic-conventional-commits` | `card_type: tutorial` | `estimated_minutes: 10` | `sort_order: 3`
- **Description**: Structure commits so teammates can review, bisect, and revert changes effortlessly.
- **Learning Objectives**: Split mixed work into atomic commits and format subjects using Conventional Commits.
- **Main Content**:
  An **atomic commit** represents one logical change (all tests pass, one purpose). Pair it with **Conventional Commits**:
  `<type>(<scope>): <imperative subject <= 72 chars>`
  - `feat`: New user-facing capability
  - `fix`: Bug fix
  - `docs`: Documentation only
  - `refactor`: Code restructuring without behavior change
  - `test`: Adding or fixing tests
  - `chore`: Build, tooling, or config
- **Practical Example & Commands**:
  ```bash
  git commit -m "feat(tasks): add subtask completion toggle"
  git commit -m "fix(auth): reject suspended accounts in middleware"
  git commit --amend          # Fix the last unpushed commit message/contents
  ```
- **Demonstration**: Good: `"fix(api): handle empty CSV upload gracefully"`. Bad: `"wip"`, `"fixed stuff"`, `"asdf"`.
- **Common Mistakes**: Combining a feature, a formatting sweep, and a bug fix in one 40-file commit; amending commits already pushed to a shared branch.
- **Best Practices**: Write subjects in imperative mood ("add X", not "added X"); keep each commit focused enough to revert cleanly with `git revert <sha>`.
- **Additional Resources**: [Conventional Commits 1.0.0](https://www.conventionalcommits.org/)

---

## Level 2 Cards

### CC-2.1: Branching Strategies for Fast-Moving Teams & Hackathons
- **DB Mapping**: `slug: branching-strategies` | `card_type: explanation` | `estimated_minutes: 12` | `sort_order: 1`
- **Description**: Keep `main` always deployable while multiple teammates build features in parallel.
- **Learning Objectives**: Apply short-lived feature branches (`GitHub Flow`) and consistent branch naming.
- **Main Content**:
  For hackathons and modern web teams, **GitHub Flow** beats heavy branching models:
  1. `main` is **always deployable**—never commit broken code directly to `main`.
  2. Branch from `main` for every task: `feat/leaderboard-filters`, `fix/login-redirect`, `docs/setup-guide`.
  3. Keep branches short-lived (hours to 1–2 days) and merge via Pull Request.
- **Practical Example & Commands**:
  ```bash
  git switch main
  git pull origin main
  git switch -c feat/user-profile-card
  # ... commit work ...
  git push -u origin feat/user-profile-card
  ```
- **Demonstration**: Two teammates branch from `main` (`feat/nav` and `feat/footer`), push independently, and open PRs without blocking each other's deploys.
- **Common Mistakes**: Working on `main` directly; creating a new branch while still checked out on another unfinished feature branch instead of `main`.
- **Best Practices**: Protect `main` via GitHub Branch Protection (require PR before merge); delete branches after merging.
- **Additional Resources**: [GitHub Flow Guide](https://docs.github.com/en/get-started/using-github/github-flow)

---

### CC-2.2: Syncing Branches Safely — Fetch, Merge, and Rebase
- **DB Mapping**: `slug: fetch-merge-rebase` | `card_type: tutorial` | `estimated_minutes: 15` | `sort_order: 2`
- **Description**: Pull teammates' merged work into your feature branch cleanly without corrupting shared history.
- **Learning Objectives**: Contrast `git fetch`, `git merge`, and `git rebase`, and know when to use `--force-with-lease`.
- **Main Content**:
  - `git fetch origin`: Downloads remote updates without touching your working branch.
  - `git merge origin/main`: Creates a merge commit preserving exact branch history (safest for shared branches).
  - `git rebase origin/main`: Replays your unshared commits on top of the latest `main` for a clean linear history.
  - **Golden Rule of Rebase**: Never rebase commits that other teammates have already pulled! If you rebased your own unshared PR branch, push with `git push --force-with-lease` (never bare `--force`).
- **Practical Example & Commands**:
  ```bash
  git fetch origin
  git rebase origin/main          # Replay local feature commits onto latest main
  git push --force-with-lease     # Safely update your own PR branch
  ```
- **Demonstration**: Simulate `main` advancing by 1 commit while `feat/api` has 2 local commits; run `git fetch origin && git rebase origin/main` and inspect `git log --oneline --graph`.
- **Common Mistakes**: Using `git push --force` (can overwrite a teammate's push); rebasing `main` itself.
- **Best Practices**: Sync with `origin/main` at least once before opening a PR so conflicts are caught early.
- **Additional Resources**: [Atlassian — Merging vs Rebasing](https://www.atlassian.com/git/tutorials/merging-vs-rebasing)

---

### CC-2.3: Anatomy of a High-Signal Pull Request
- **DB Mapping**: `slug: high-signal-pull-requests` | `card_type: reference` | `estimated_minutes: 10` | `sort_order: 3`
- **Description**: Write Pull Requests that reviewers can understand and approve in minutes, not hours.
- **Learning Objectives**: Structure PR titles, descriptions, issue links (`Closes #12`), and verification evidence.
- **Main Content**:
  A PR is a communication artifact for your team:
  1. **Title**: Clear summary (e.g., `feat(domains): add level unlock indicator`).
  2. **Summary (What & Why)**: 2–4 bullets explaining the change and design choice.
  3. **Linked Issue**: `Closes #12` or `Fixes #18` to auto-close the issue on merge.
  4. **How Verified**: Exact commands run (`npm test`, manual browser check, screenshot for UI).
  5. **Self-Review**: Read your own `Files changed` tab before requesting review.
- **Practical Example & Commands**:
  ```markdown
  ## Summary
  - Added level unlock calculation for `min_xp` rule.
  Closes #14
  ## Verification
  - `npm test -- level-unlock.test.ts` (4/4 passing)
  ```
- **Demonstration**: Compare a 1-word PR ("update") vs. a structured PR using `.github/pull_request_template.md`.
- **Common Mistakes**: Opening a 1,500-line mega-PR touching 30 files; forgetting to self-review debug `console.log`s.
- **Best Practices**: Keep PRs focused (<400 lines when possible); mark incomplete work as **Draft PR**.
- **Additional Resources**: [GitHub Docs — Creating a Pull Request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request)

---

## Level 3 Cards

### CC-3.1: Demystifying Merge Conflicts & Safe Resolution
- **DB Mapping**: `slug: merge-conflict-resolution` | `card_type: tutorial` | `estimated_minutes: 15` | `sort_order: 1`
- **Description**: Understand why conflicts happen and resolve them systematically without losing teammate code.
- **Learning Objectives**: Interpret conflict markers and verify resolved files before completing the merge/rebase.
- **Main Content**:
  A conflict occurs when two branches edit the **same lines** (or one deletes a file another edits). Git pauses and inserts markers:
  ```text
  <<<<<<< HEAD (Current Change)
  const timeoutMs = 5000;
  =======
  const timeoutMs = 10000;
  >>>>>>> origin/main (Incoming Change)
  ```
  **Resolution Steps**:
  1. Run `git status` to list all conflicted files.
  2. Open each file, decide whether to keep Current, Incoming, or **combine both** logically, and **delete all `<<<<<<<`, `=======`, `>>>>>>>` lines**.
  3. Run tests/lint to confirm nothing broke.
  4. Stage (`git add <file>`) and finish (`git commit` for merge, or `git rebase --continue` for rebase; `git merge --abort` / `git rebase --abort` to back out safely).
- **Practical Example & Commands**:
  ```bash
  git merge origin/main
  # Fix markers in src/config.ts
  git add src/config.ts
  git commit
  ```
- **Demonstration**: Two branches add different items to the same `routes` array; combining both preserves both features cleanly.
- **Common Mistakes**: Blindly clicking "Accept Current" or "Accept Incoming" and accidentally deleting a teammate's feature; leaving `>>>>>>>` markers in code.
- **Best Practices**: Communicate with the teammate who authored the conflicting lines when intent is unclear.
- **Additional Resources**: [GitHub Docs — Resolving a Merge Conflict](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/addressing-merge-conflicts/resolving-a-merge-conflict-using-the-command-line)

---

### CC-3.2: Constructive Code Reviews — What to Look For & How to Comment
- **DB Mapping**: `slug: constructive-code-reviews` | `card_type: explanation` | `estimated_minutes: 12` | `sort_order: 2`
- **Description**: Review teammates' Pull Requests for bugs, security, and clarity without nitpicking style.
- **Learning Objectives**: Apply a 4-axis review checklist and write actionable, respectful inline comments.
- **Main Content**:
  Review along 4 axes (in priority order):
  1. **Correctness & Edge Cases**: Does it meet requirements? What happens on null/empty/error inputs?
  2. **Security**: Are inputs validated? Any leaked secrets or missing auth checks?
  3. **Maintainability & Tests**: Are functions clear? Are critical paths tested?
  4. **Nits (Optional)**: Label minor style preferences `[nit]` so the author knows they are non-blocking.
- **Practical Example & Commands**:
  - Weak: *"This is wrong."*
  - Strong: *"If `userId` is undefined here, `.trim()` will throw a TypeError. Could we add an early return or Zod guard?"*
- **Demonstration**: Use GitHub's **Files changed -> Start a review -> Line comment / Suggestion block -> Submit review (Approve / Request changes / Comment)**.
- **Common Mistakes**: Approving a 300-line PR in 5 seconds with `"LGTM"`; leaving vague or personal criticism.
- **Best Practices**: Critique the code, not the author; praise clever simplifications; use GitHub `suggestion` blocks for tiny fixes.
- **Additional Resources**: [Google Engineering Practices — Code Review](https://google.github.io/eng-practices/review/)

---

### CC-3.3: Responding to Review Feedback & Iterating on PRs
- **DB Mapping**: `slug: iterating-on-pr-feedback` | `card_type: tutorial` | `estimated_minutes: 10` | `sort_order: 3`
- **Description**: Address review comments cleanly, re-request review, and merge with confidence.
- **Learning Objectives**: Push follow-up fix commits, reply clearly to threads, and use Squash & Merge appropriately.
- **Main Content**:
  1. Read every comment carefully—avoid defensive replies; ask clarifying questions if needed.
  2. Push focused follow-up commits (`fix(review): add null check on userId`) rather than force-pushing mid-review (so reviewers can see the incremental diff!).
  3. Reply to each comment with the commit SHA or explanation, resolve threads, and click **Re-request review**.
  4. On approval, use **Squash and merge** for messy feature branches or **Merge commit** when atomic commits are clean.
- **Practical Example & Commands**:
  ```bash
  git commit -m "fix(review): validate email before insert"
  git push
  ```
- **Demonstration**: Address 2 review comments in separate commits, reply with `"Fixed in abc1234"`, and re-request review.
- **Common Mistakes**: Force-pushing during an active review (erases reviewer's diff context); merging your own PR without resolving `Request changes`.
- **Best Practices**: Thank reviewers and keep discussions focused on engineering trade-offs.
- **Additional Resources**: [GitHub Docs — Incorporating Feedback](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/incorporating-feedback-in-your-pull-request)

---

## Level 4 Cards

### CC-4.1: Issues, Labels & GitHub Projects for Hackathon Execution
- **DB Mapping**: `slug: issues-and-github-projects` | `card_type: tutorial` | `estimated_minutes: 12` | `sort_order: 1`
- **Description**: Turn chaotic hackathon ideas into an organized, parallelizable backlog using Issues and Kanban boards.
- **Learning Objectives**: Write scoped Issues, apply labels, and manage flow across `Todo -> In Progress -> In Review -> Done`.
- **Main Content**:
  Every unit of work should be an **Issue** with:
  - Clear title, Context, Acceptance Criteria (checkboxes), and Assignee.
  - Labels (`feat`, `bug`, `priority:high`, `frontend`, `backend`) for instant filtering.
  - **GitHub Projects** Kanban board linked to your repo: auto-moves linked PRs to `In Review` and `Done` when merged.
- **Practical Example & Commands**:
  - Issue Acceptance Criteria: `- [ ] Endpoint returns 400 on invalid email`, `- [ ] Unit test added`.
  - PR body: `Closes #7` links the PR directly to Issue #7.
- **Demonstration**: Create 3 issues, add them to a GitHub Project board, assign owners, and move 1 issue to `In Progress`.
- **Common Mistakes**: Creating vague issues (`"Build backend"`) that take 12 hours and block everyone; forgetting to assign owners.
- **Best Practices**: Scope each issue to 1–3 hours of work during a hackathon.
- **Additional Resources**: [GitHub Docs — Planning with Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects)

---

### CC-4.2: GitHub Actions Fundamentals — Automated PR Quality Gates
- **DB Mapping**: `slug: github-actions-ci` | `card_type: code_example` | `estimated_minutes: 15` | `sort_order: 2`
- **Description**: Automatically run linting, typechecks, and tests on every Pull Request before humans review it.
- **Learning Objectives**: Author a `.github/workflows/ci.yml` workflow triggered on `pull_request` and `push`.
- **Main Content**:
  GitHub Actions runs automated jobs on GitHub-hosted runners whenever events occur:
  - **`on: [push, pull_request]`**: Triggers on pushes to `main` and every PR update.
  - **`jobs` -> `steps`**: Checkout code (`actions/checkout@v4`), setup runtime (`actions/setup-node@v4`), install dependencies (`npm ci`), and run checks (`npm run lint`, `npm test`).
- **Practical Example & Commands**:
  ```yaml
  name: CI
  on:
    push:
      branches: [main]
    pull_request:
      branches: [main]
  jobs:
    verify:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v4
        - uses: actions/setup-node@v4
          with:
            node-version: 22
            cache: npm
        - run: npm ci
        - run: npm run lint
        - run: npm test
  ```
- **Demonstration**: Push a PR with a failing test -> observe red `X` check on the PR -> fix test -> push -> observe green checkmark.
- **Common Mistakes**: Hardcoding secrets in workflow YAML instead of `${{ secrets.MY_KEY }}`; running `npm install` instead of deterministic `npm ci`.
- **Best Practices**: Pin major action versions (`@v4`); keep CI fast (<3 min) so teammates don't bypass it.
- **Additional Resources**: [GitHub Actions Quickstart](https://docs.github.com/en/actions/quickstart)

---

### CC-4.3: Hackathon Collaboration Playbook — Roles, Timeboxing & Demo Prep
- **DB Mapping**: `slug: hackathon-collaboration-playbook` | `card_type: explanation` | `estimated_minutes: 10` | `sort_order: 3`
- **Description**: Coordinate a 2–4 person engineering team under tight hackathon deadlines without merge chaos.
- **Learning Objectives**: Establish branch ownership, integration checkpoints, and feature-freeze discipline.
- **Main Content**:
  1. **Hour 0–1 (Setup)**: One person initializes the repo, `.gitignore`, CI, and Project board; everyone clones and verifies local run.
  2. **Clear Ownership**: Split by vertical slice or module so teammates rarely edit the same files simultaneously.
  3. **Integration Checkpoints**: Merge small PRs every 2–3 hours—never wait until the last 30 minutes to merge 4 branches!
  4. **Feature Freeze (T-2 hours)**: Stop adding features; focus exclusively on bug fixes, deployment, and demo script.
- **Practical Example & Commands**:
  ```bash
  # Quick tag before final demo freeze
  git tag -a v0.1.0-demo -m "Hackathon demo freeze"
  git push origin v0.1.0-demo
  ```
- **Demonstration**: Run a 15-minute mid-sprint sync: check open PRs, resolve blockers, merge ready work to `main`.
- **Common Mistakes**: "Big-bang" integration 20 minutes before submission; pushing untested hotfixes directly to `main` during the demo.
- **Best Practices**: Keep `main` demo-ready at all times; assign one person as Release/Merge Captain during the final 2 hours.
- **Additional Resources**: [GitHub — Collaborating with Pull Requests](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests)
