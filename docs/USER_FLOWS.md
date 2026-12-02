# DEVQUEST — User Flows & Student Experience

## 1. Student Page Hierarchy & Navigation

```text
/                         ──▶ Public landing / redirect to /dashboard if authenticated
/login, /register         ──▶ Better Auth (Email + GitHub OAuth, invite activation)
/dashboard                ──▶ Student home: XP, rank, streak, next task, announcements
/domains                  ──▶ Domain catalogue (published + coming_soon)
/domains/[slug]           ──▶ Domain overview, levels, domain XP, prerequisites
/tasks/[taskId]           ──▶ Task workspace: instructions, steps, hints, submission, feedback
/leaderboard              ──▶ Global, Weekly, and Domain-filtered leaderboards
/competitions             ──▶ Active, upcoming, and past competitions
/competitions/[slug]      ──▶ Competition rules, linked tasks, live standings
/notifications            ──▶ Full notification feed & announcements archive
/profile                  ──▶ XP history, achievements, GitHub handle, preferences
```

### Primary Navigation
- **Top Bar**: Brand logo, Quick Search (domains/tasks), Unread Notifications Bell (Realtime badge), XP pill, Profile avatar menu.
- **Left Sidebar (Desktop) / Bottom Nav (Mobile)**: Dashboard, Domains, Leaderboard, Competitions, Profile. (Users with staff roles see an explicit **Admin Control Center** switch link to `/admin`.)

## 2. Core Student Journeys

### Journey A: Onboarding & First Task
1. Student signs up or accepts CSV-imported invite link -> Better Auth creates `auth.users` -> `public.provision_new_user()` creates `profiles`, `user_stats`, `notification_preferences`, and assigns `student` role in `user_roles`.
2. Student lands on `/dashboard` -> sees `Collaborative Engineering / GitHub` domain highlighted -> clicks into `/domains/github`.
3. Student reads Level 1 Content Cards (marks read via direct Supabase RLS write) -> opens Task 1.
4. Student completes subtasks (`step_completions`), submits GitHub repo URL + notes -> `POST /api/v1/tasks/{taskId}/submissions` with `Idempotency-Key`.

### Journey B: Task Completion & Evaluation Lifecycle

```mermaid
stateDiagram-v2
    [*] --> not_started
    not_started --> in_progress: Open task / complete a step
    in_progress --> submitted: Submit evidence (auto or manual)
    submitted --> completed: Auto-verified OR Evaluator approves
    submitted --> changes_requested: Evaluator rejects / requests changes
    changes_requested --> submitted: Student submits new attempt
    completed --> [*]
```

- **Auto-evaluated tasks** (`reading`, `quiz`, or automated checks): `POST /api/v1/tasks/{taskId}/submissions` evaluates server-side inside a single Postgres transaction, marks `approved`, awards XP + First Blood (if eligible & first), updates `user_stats`, and emits notifications.
- **Manual / Hybrid tasks** (`github_task`, `project`): Submission enters `pending`; Evaluator/Domain Manager reviews in `/admin/submissions`, records `approved` or `rejected` in `submission_reviews`, which atomically triggers XP allocation (on `approved`) and a Realtime notification to the student.

### Journey C: Progression & Unlocking Rules
1. **Domain Gate**: Only `status = 'published'` domains can be entered. `coming_soon` domains show overview cards with locked CTA.
2. **Level Gate**:
   - `always_open`: Accessible immediately.
   - `previous_level_completed`: Requires all `required` tasks in `level_number - 1` to have `user_task_progress.status = 'completed'`.
   - `min_xp`: Requires `user_domain_stats.domain_xp >= levels.min_domain_xp`.
3. **Task Prerequisites**: Evaluated server-side (`task_prerequisites`). `required` prerequisites block submission until completed; `recommended` prerequisites display an advisory banner without blocking.

### Journey D: Competition Participation
1. Student views `/competitions`, clicks **Join Competition** (`POST /api/v1/competitions/{id}/join`).
2. Completes competition-linked tasks before `ends_at`.
3. Approved submissions linked to the active competition update `competition_participants.score` and competition rankings.

## 3. Empty, Error & Edge States

| Scenario | UI & System Behavior |
| :--- | :--- |
| **Account `suspended` or `deactivated`** | Middleware + RLS block access; redirect to `/account-status` explaining status and admin contact. |
| **Coming Soon Domain** | Displays domain syllabus preview and "Coming Soon" badge; no task/submission actions rendered. |
| **Locked Level / Unmet Prerequisite** | Shows exact unmet prerequisite task(s) or required domain XP with deep links to complete them. |
| **Duplicate Submission Attempt** | Prevented by partial unique index (`pending`/`under_review` or already `approved`) + idempotency key; UI disables submit while pending and shows existing submission status. |
| **Deadline Passed** | Server rejects late submission with `422 TASK_DEADLINE_PASSED`; UI displays read-only mode. |
| **No Submissions / Empty Leaderboard** | Friendly empty state with CTA to the first published task. |
