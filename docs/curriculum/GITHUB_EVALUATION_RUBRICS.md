# Collaborative Engineering / GitHub — Submission, Verification & Evaluation Rubrics

## 1. Evidence Policy

- **Prefer live GitHub artifacts** (`github_url` pointing to public Repo, Commit, PR, Issue, or Project board) over screenshots.
- **Screenshots** are only optional supplementary evidence (e.g., if a GitHub Project board is private or an Actions log expired).

## 2. Automated vs. Manual Verification Analysis (GitHub REST API Feasibility)

> **Important**: Phase 2 MVP architecture does **not** include live GitHub REST API integration. Below is the feasibility, security, and maintenance evaluation for Phase 4+.

| Dimension | Manual Evaluation (MVP) | Automated GitHub REST API (Post-MVP) | Hybrid (Recommended Path) |
| :--- | :--- | :--- | :--- |
| **How it works** | Evaluators inspect `github_url` + `submission_text` in `/admin/submissions` using structured rubrics | Server fetches `/repos/{owner}/{repo}/pulls/{num}`, `/commits`, `/actions/runs` via GitHub REST API | Server runs deterministic URL/format checks on submit; Evaluators verify qualitative quality (or optional read-only GitHub API pre-check populates reviewer hints) |
| **Complexity** | Zero external API integration | Requires GitHub App / PAT token management, rate-limit handling (60 req/hr unauthenticated vs. 5,000 req/hr authenticated), and retry/timeout logic | Low in MVP; incremental Edge Function/service addition later |
| **Security & SSRF** | Standard HTTPS `github.com` allowlist | Must strictly allowlist `api.github.com` only, never follow arbitrary redirects, protect GitHub App private keys, and handle private repo 404s safely | Strict `https://github.com/<owner>/<repo>/...` regex in Zod |
| **Quality / Gaming Risk** | High accuracy—catches meaningless commits or fake PRs | Can verify *structure* (PR exists, CI passed, commit count), but **cannot** reliably judge whether a code review comment is constructive or a conflict resolution dropped logic | Best balance: automate structural checks later, keep human review for code review & conflict quality |
| **Maintenance** | Minimal—just rubric updates | Breaks if GitHub API headers/rate limits change or students submit private repos | Low maintenance in MVP |

**Recommendation**:
1. **MVP**: Use **`evaluation_mode = 'manual'`** for `T-1.1` through `T-4.2` (with strict Zod `https://github.com/...` URL validation), and **`evaluation_mode = 'auto'`** for DEVQUEST Orientation's practice task.
2. **Post-MVP Enhancement**: Add an optional read-only GitHub API **pre-check helper** (`hybrid` mode) that fetches PR mergeability, CI status, and commit count to pre-fill reviewer checklists in `/admin/submissions` without auto-approving qualitative tasks.

---

## 3. Evaluator Rubrics (`T-1.1` to `T-4.1`)

Evaluators use these binary/checklist criteria in `/admin/submissions` (`submission_reviews.rubric_scores`). All **Must-Pass** items are required for `approved`; otherwise select `changes_requested` or `rejected` with specific actionable feedback.

| Task | Must-Pass Criteria (All Required) | Common Rejection Reasons |
| :--- | :--- | :--- |
| **T-1.1** | 1. Public repo on `main`. 2. `.gitignore` excludes `.env`/deps. 3. `.env.example` has >= 2 keys. 4. `README.md` has setup steps. 5. Zero `.env` in Git history. | `.env` committed in initial commit; empty README |
| **T-1.2** | 1. 3 distinct commits (`docs`, `feat`, `test`/`chore`). 2. No mixed-concern files in a commit. 3. Conventional Commit subjects `<= 72` chars. | Combined files in one commit; `"wip"` messages |
| **T-2.1** | 1. Linked GitHub Issue exists. 2. Branch `feat/*` created from `main`. 3. PR targets `main` with `Closes #N` & summary. | Direct push to `main`; missing issue link |
| **T-2.2** | 1. `main` has >= 1 newer commit. 2. Feature branch synced cleanly with `origin/main`. 3. PR has zero conflicts and clean commit diff. | Duplicate commits; un-synced stale branch |
| **T-3.1** | 1. 2 files had conflicting edits across 2 branches. 2. Both branches' additions preserved. 3. Zero `<<<<<<<`/`=======`/`>>>>>>>` markers. | Overwrote Team A's changes; broken JSON syntax |
| **T-3.2** | 1. >= 3 constructive inline comments on a PR. 2. >= 1 follow-up fix commit on own PR. 3. Review threads replied/resolved. | `"LGTM"`-only review; force-pushing mid-review |
| **T-4.1** | 1. 3 labeled Issues with checkboxes. 2. Public Project board with Issues organized. 3. `.github/workflows/ci.yml` runs on `pull_request` with green check. | Private Project board; CI only on `push`, not `pull_request` |
| **T-4.2** | See 100-point rubric (`>= 75` pts, zero auto-rejections) in [GITHUB_FINAL_CHALLENGE.md](./GITHUB_FINAL_CHALLENGE.md). | Direct feature commits to `main`; missing CI or conflict demo |
