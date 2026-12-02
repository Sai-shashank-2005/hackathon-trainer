# DEVQUEST — API Endpoint Catalogue (`/api/v1`)

Total REST endpoints: **54** across 12 API modules.  
All endpoints return the standard `{ data, meta }` / `{ error }` envelopes defined in [API_ARCHITECTURE.md](./API_ARCHITECTURE.md) and enforce JWT verification via `supabase.auth.getUser()` plus [API_SECURITY.md](./API_SECURITY.md) rate limits.

---

## 1. Identity & Profiles (3 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/me` | Get current user profile, roles, managed domains, and stats | Auth (any active role) | — | `200 { profile, roles, managed_domain_ids, stats }` · `401`, `403 ACCOUNT_INACTIVE` | 120/min |
| `PATCH /api/v1/me` | Update own profile (`full_name`, `username`, `github_handle`, `bio`, `avatar_url`) | Auth (any active role) | Body: partial profile fields (Zod strict, HTTPS avatar URL) | `200 { profile }` · `400`, `409 USERNAME_TAKEN` | 30/min |
| `PATCH /api/v1/me/notification-preferences` | Update own notification opt-in settings | Auth (any active role) | Body: boolean flags (`in_app_enabled`, `task_published`, etc.) | `200 { preferences }` · `400` | 30/min |

---

## 2. Students & Cohorts (7 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/admin/students` | List/search students with cohort & XP summary | `training_admin`, `super_admin` | Query: `page`, `limit`, `status`, `cohort_id`, `q`, `sort` | `200 { items[], pagination }` · `403` | 120/min |
| `POST /api/v1/admin/students` | Provision a single student account | `training_admin`, `super_admin` | Body: `{ email, full_name, username?, cohort_id? }` | `201 { student }` · `400`, `409 EMAIL_EXISTS` | 30/min |
| `POST /api/v1/admin/students/import` | Bulk import students via CSV | `training_admin`, `super_admin` | Body: `{ csv_content, default_cohort_id? }` (max 500 rows) | `200 { created, skipped, errors[] }` · `400`, `413` | 5/hour |
| `PATCH /api/v1/admin/students/{studentId}/status` | Activate, suspend, or deactivate student | `training_admin`, `super_admin` | Path: `studentId` (uuid); Body: `{ status, reason }` | `200 { profile }` · `400`, `404` | 30/min |
| `GET /api/v1/admin/cohorts` | List cohorts with member counts | `training_admin`, `super_admin`, `event_manager` | Query: `page`, `limit`, `is_active` | `200 { items[] }` · `403` | 120/min |
| `POST /api/v1/admin/cohorts` | Create cohort | `training_admin`, `super_admin` | Body: `{ name, slug, description?, start_date?, end_date? }` | `201 { cohort }` · `400`, `409` | 30/min |
| `POST /api/v1/admin/cohorts/{cohortId}/members` | Assign/remove students in cohort | `training_admin`, `super_admin` | Path: `cohortId`; Body: `{ add_user_ids[], remove_user_ids[] }` | `200 { added, removed }` · `400`, `404` | 30/min |

---

## 3. Domains & Levels (6 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/domains` | List domains (`published` & `coming_soon` for students; all for admins) | Auth (any active role) | Query: `status?`, `page`, `limit` | `200 { items[] }` | 120/min |
| `GET /api/v1/domains/{slug}` | Get domain details, levels, unlock state, cards & tasks summary | Auth (any active role) | Path: `slug` | `200 { domain, levels[], domain_xp }` · `404` | 120/min |
| `POST /api/v1/admin/domains` | Create new learning domain | `training_admin`, `super_admin` | Body: `{ slug, title, description, cover_image_url?, status?, sort_order? }` | `201 { domain }` · `400`, `409 SLUG_EXISTS` | 30/min |
| `PATCH /api/v1/admin/domains/{domainId}` | Update/publish/archive domain | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `domainId`; Body: partial domain fields | `200 { domain }` · `403`, `404` | 30/min |
| `POST /api/v1/admin/domains/{domainId}/levels` | Create level in domain | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `domainId`; Body: `{ level_number, slug, title, unlock_rule, min_domain_xp? }` | `201 { level }` · `400`, `403`, `409` | 30/min |
| `PATCH /api/v1/admin/levels/{levelId}` | Update/publish/archive level | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `levelId`; Body: partial level fields | `200 { level }` · `403`, `404` | 30/min |

---

## 4. Content Cards & Resources (4 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /api/v1/content-cards/{cardId}/read` | Mark content card as read (idempotent) | Auth (any active role) | Path: `cardId` | `200 { read_at }` · `404` | 60/min |
| `POST /api/v1/admin/levels/{levelId}/content-cards` | Create content card | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `levelId`; Body: `{ slug, title, summary, body_mdx, card_type, media_urls?, external_links?, estimated_minutes? }` | `201 { content_card }` · `400`, `403` | 30/min |
| `PATCH /api/v1/admin/content-cards/{cardId}` | Update/publish/archive content card | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `cardId`; Body: partial content card fields | `200 { content_card }` · `403`, `404` | 30/min |
| `POST /api/v1/admin/tasks/{taskId}/resources` | Add resource link to task | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `taskId`; Body: `{ title, resource_type, url, sort_order? }` | `201 { resource }` · `400`, `403` | 30/min |

---

## 5. Tasks & Subtasks (5 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/tasks/{taskId}` | Get task workspace (current version, steps, resources, prerequisites, user progress) | Auth (any active role) | Path: `taskId` | `200 { task, version, steps[], resources[], prerequisites[], progress }` · `403 LOCKED`, `404` | 120/min |
| `POST /api/v1/admin/levels/{levelId}/tasks` | Create draft task + initial version | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `levelId`; Body: task + version spec | `201 { task, version }` · `400`, `403` | 30/min |
| `PATCH /api/v1/admin/tasks/{taskId}` | Update task; creates new `task_version` if published | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `taskId`; Body: partial task/version fields | `200 { task, version }` · `400`, `403`, `404` | 30/min |
| `POST /api/v1/admin/tasks/{taskId}/publish` | Publish or archive task & emit notifications | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `taskId`; Body: `{ status: 'published' \| 'archived' }` | `200 { task }` · `400`, `403`, `404` | 20/min |
| `POST /api/v1/admin/tasks/{taskId}/steps` | Create/reorder subtasks for draft/new version | `training_admin`, `super_admin`, scoped `domain_manager` | Path: `taskId`; Body: `{ steps: [{ step_number, title, instructions_md, is_required }] }` | `201 { steps[] }` · `400`, `403` | 30/min |

---

## 6. Progress Tracking (2 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/me/progress` | Get student progress summary across domains & levels | Auth (any active role) | Query: `domain_id?` | `200 { domains[], recent_tasks[] }` | 120/min |
| `POST /api/v1/tasks/{taskId}/steps/{stepId}/toggle` | Toggle subtask completion and update `user_task_progress` | Auth (any active role) | Path: `taskId`, `stepId`; Body: `{ completed: boolean }` | `200 { step_id, completed, task_progress }` · `403`, `404` | 60/min |

---

## 7. Submissions & Reviews (5 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/tasks/{taskId}/submissions` | List current student's submissions & reviews for task | Auth (any active role) | Path: `taskId` | `200 { items[] }` | 120/min |
| `POST /api/v1/tasks/{taskId}/submissions` | Submit task evidence (auto-evaluates or queues for review) | Auth (any active role) | Header: `Idempotency-Key`; Body: `{ github_url?, submission_text?, attachment_paths?, payload?, competition_id? }` | `201 { submission, xp_awarded?, first_blood? }` · `400`, `409 DUPLICATE_SUBMISSION`, `422 TASK_DEADLINE_PASSED` | 10/min |
| `POST /api/v1/uploads/sign` | Issue short-lived signed Supabase Storage upload URL | Auth (any active role) | Body: `{ task_id, file_name, mime_type, file_size_bytes }` | `200 { upload_url, storage_path, expires_in }` · `400`, `413` | 15/min |
| `GET /api/v1/admin/submissions` | List review queue (`pending`/`under_review`/`approved`/`rejected`) | `evaluator`, scoped `domain_manager`, `training_admin`, `super_admin` | Query: `status`, `domain_id`, `task_id`, `cohort_id`, `page`, `limit` | `200 { items[], pagination }` · `403` | 120/min |
| `POST /api/v1/admin/submissions/{submissionId}/review` | Atomically approve/reject submission, award XP & First Blood | `evaluator`, scoped `domain_manager`, `training_admin`, `super_admin` | Path: `submissionId`; Body: `{ decision: 'approved' \| 'rejected' \| 'changes_requested', feedback_md, rubric_scores? }` | `200 { review, submission, xp_awarded, first_blood_awarded }` · `400`, `403`, `409 ALREADY_REVIEWED` | 60/min |

---

## 8. Gamification, XP & First Blood (4 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/me/xp-ledger` | Paginated personal XP transaction history | Auth (any active role) | Query: `domain_id?`, `cursor?`, `limit` | `200 { items[], next_cursor }` | 120/min |
| `GET /api/v1/tasks/{taskId}/first-blood` | Get First Blood status/winner for a task | Auth (any active role) | Path: `taskId` | `200 { eligible, claimed, winner? }` | 120/min |
| `POST /api/v1/admin/gamification/xp-adjustments` | Issue audited manual XP adjustment | `training_admin`, `super_admin` | Header: `Idempotency-Key`; Body: `{ user_id, domain_id?, xp_delta, reason }` | `201 { ledger_entry, user_stats }` · `400`, `403` | 20/min |
| `GET /api/v1/admin/gamification/xp-ledger` | Audit XP transactions across students | `training_admin`, `super_admin` | Query: `user_id?`, `event_type?`, `page`, `limit` | `200 { items[], pagination }` · `403` | 120/min |

---

## 9. Leaderboards & Achievements (5 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/leaderboards/global` | Global total XP leaderboard + caller's rank | Auth (any active role) | Query: `cohort_id?`, `page`, `limit` | `200 { entries[], my_rank }` | 120/min |
| `GET /api/v1/leaderboards/weekly` | Weekly XP leaderboard + reset timestamp | Auth (any active role) | Query: `cohort_id?`, `page`, `limit` | `200 { entries[], my_rank, resets_at }` | 120/min |
| `GET /api/v1/leaderboards/domains/{domainId}` | Domain-specific XP leaderboard | Auth (any active role) | Path: `domainId`; Query: `page`, `limit` | `200 { entries[], my_rank }` | 120/min |
| `GET /api/v1/achievements` | List active achievements + caller unlock status | Auth (any active role) | — | `200 { items[] }` | 120/min |
| `POST /api/v1/admin/achievements` | Create achievement definition | `training_admin`, `super_admin` | Body: `{ slug, title, description, category, rule_type, rule_config, xp_bonus }` | `201 { achievement }` · `400`, `409` | 20/min |

---

## 10. Competitions (5 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/competitions` | List competitions (`scheduled`, `active`, `ended`, `results_published`) | Auth (any active role) | Query: `status?`, `page`, `limit` | `200 { items[] }` | 120/min |
| `GET /api/v1/competitions/{slug}` | Get competition rules, linked tasks, and standings | Auth (any active role) | Path: `slug` | `200 { competition, tasks[], standings[] }` · `404` | 120/min |
| `POST /api/v1/competitions/{competitionId}/join` | Enroll student in active/scheduled competition | Auth (any active role) | Path: `competitionId` | `200 { participant }` · `409 ALREADY_JOINED`, `422` | 30/min |
| `POST /api/v1/admin/competitions` | Create competition & link tasks | `event_manager`, `training_admin`, `super_admin` | Body: `{ slug, title, description, rules_md, starts_at, ends_at, task_ids[], reward_config }` | `201 { competition }` · `400`, `403`, `409` | 20/min |
| `PATCH /api/v1/admin/competitions/{competitionId}` | Update schedule, status, or publish results | `event_manager`, `training_admin`, `super_admin` | Path: `competitionId`; Body: partial competition fields | `200 { competition }` · `403`, `404` | 20/min |

---

## 11. Notifications & Announcements (4 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/notifications` | List caller's notifications + unread count | Auth (any active role) | Query: `unread_only?`, `cursor?`, `limit` | `200 { items[], unread_count, next_cursor }` | 120/min |
| `POST /api/v1/notifications/{notificationId}/read` | Mark single notification read | Auth (any active role) | Path: `notificationId` | `200 { read_at }` · `404` | 60/min |
| `POST /api/v1/notifications/read-all` | Mark all unread notifications read | Auth (any active role) | — | `200 { updated_count }` | 20/min |
| `POST /api/v1/admin/announcements` | Publish targeted announcement & fan-out notifications | `event_manager`, `training_admin`, `super_admin` | Body: `{ title, body_md, target_type, target_cohort_id?, target_user_id?, priority? }` | `201 { announcement, recipient_count }` · `400`, `403` | 10/min |

---

## 12. Admin Roles, Audit & Analytics (4 Endpoints)

| Method & URL | Purpose | Auth & Roles | Params / Body | Response & Errors | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PUT /api/v1/admin/users/{userId}/roles` | Set user roles (`super_admin` required for `super_admin`/`training_admin`) | `super_admin` (or `training_admin` for lower roles) | Path: `userId`; Body: `{ roles: app_role[] }` | `200 { roles }` · `403`, `404` | 20/min |
| `PUT /api/v1/admin/domains/{domainId}/managers` | Assign/replace `domain_manager` users for a domain | `training_admin`, `super_admin` | Path: `domainId`; Body: `{ user_ids: uuid[] }` | `200 { manager_ids }` · `403`, `404` | 20/min |
| `GET /api/v1/admin/audit-logs` | Query immutable admin audit logs | `training_admin`, `super_admin` | Query: `actor_id?`, `entity_type?`, `cursor?`, `limit` | `200 { items[], next_cursor }` · `403` | 60/min |
| `GET /api/v1/admin/analytics/overview` | Platform KPIs (students, active rate, pending queue, domain stats) | `training_admin`, `super_admin` | Query: `window_days?` (7/30/90) | `200 { kpis, domain_activity[], xp_distribution[] }` · `403` | 60/min |
