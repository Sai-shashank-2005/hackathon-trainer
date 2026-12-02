# DEVQUEST — Notification & Realtime Architecture

## 1. Event-Driven Notification Model

Notifications are persisted in `notifications` and delivered in-app via Server-Sent Events (`GET /api/v1/notifications/stream`) backed by PostgreSQL `LISTEN/NOTIFY`.

| Event (`event_type`) | Trigger Source | Recipients | Preference Key Checked |
| :--- | :--- | :--- | :--- |
| `domain_published` | Admin publishes a domain (`draft`/`coming_soon` -> `published`) | Active students | `domain_published` |
| `content_published` | Admin publishes major content card | Active students (optional toggle) | `domain_published` |
| `task_published` | Admin publishes a new task | Active students | `task_published` |
| `task_updated` | Admin publishes a new `task_version` for an active task | Students with `in_progress` on task | `task_published` |
| `submission_approved` | Auto-eval or Evaluator approves submission | Submitting student | `submission_reviewed` |
| `submission_rejected` | Evaluator rejects / requests changes | Submitting student | `submission_reviewed` |
| `achievement_unlocked` | Achievement awarded in DB transaction | Unlocking student | `achievement_unlocked` |
| `competition_announced` | Event Manager publishes competition | Active students | `competition_updates` |
| `competition_ending_soon` | `node-cron` worker (24h before `ends_at`) | Enrolled participants | `competition_updates` |
| `announcement` | Admin publishes announcement | `all`, `cohort`, or specific `user` | `announcements` (unless `priority = 'urgent'`) |

## 2. Anti-Spam & Fan-Out Rules

- **Preference Filtering**: Fan-out queries join `notification_preferences` and skip users who opted out of that category (except `urgent` security/deadline announcements).
- **Bulk Fan-Out**: For 100–200 students, a single set-based `INSERT INTO notifications (...) SELECT ... FROM profiles JOIN notification_preferences ...` completes in milliseconds without per-user loops.
- **Deduplication**: `competition_ending_soon` uses a guard check (`NOT EXISTS` matching `entity_id` + `event_type`) so cron retries never double-notify.

## 3. Selective Realtime & Unread Counts

- **Unread Badge**: Queried via indexed partial index `(user_id, created_at DESC) WHERE is_read = false`.
- **Realtime Stream (SSE)**: The browser connects to `GET /api/v1/notifications/stream`, which listens to PostgreSQL `LISTEN/NOTIFY` events scoped strictly to the authenticated `user_id` (plus polling fallback on `/notifications`).
- **Competition Standings**: On `/competitions/[slug]`, clients optionally subscribe to `competition_participants:competition_id=eq.<id>` for live score updates.
