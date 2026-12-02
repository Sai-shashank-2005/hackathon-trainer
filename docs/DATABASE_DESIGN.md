# DEVQUEST — Database Design (PostgreSQL / Supabase)

All tables live in the `public` schema with `RLS ENABLED` and `FORCE ROW LEVEL SECURITY` where applicable. Every primary key uses `uuid DEFAULT gen_random_uuid()` unless a natural composite key is superior. Timestamps use `timestamptz NOT NULL DEFAULT now()`.

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    profiles ||--o{ cohort_members : joins
    cohorts ||--o{ cohort_members : contains
    profiles ||--o{ domain_managers : manages
    domains ||--o{ domain_managers : assigned_to
    domains ||--o{ levels : contains
    levels ||--o{ content_cards : contains
    levels ||--o{ tasks : contains
    tasks ||--o{ task_versions : versioned_by
    tasks ||--o{ task_steps : has_subtasks
    tasks ||--o{ task_prerequisites : requires
    tasks ||--o{ task_resources : links
    profiles ||--o{ user_task_progress : tracks
    tasks ||--o{ user_task_progress : tracked_in
    profiles ||--o{ step_completions : completes
    task_steps ||--o{ step_completions : completed_in
    profiles ||--o{ submissions : submits
    tasks ||--o{ submissions : receives
    submissions ||--o{ submission_reviews : reviewed_by
    submissions ||--o| challenge_winners : wins_first_blood
    profiles ||--o{ xp_ledger : earns
    profiles ||--|| user_stats : summarizes
    profiles ||--o{ user_domain_stats : summarizes_domain
    achievements ||--o{ user_achievements : awarded
    profiles ||--o{ user_achievements : unlocks
    competitions ||--o{ competition_tasks : includes
    competitions ||--o{ competition_participants : enrolls
    profiles ||--o{ notifications : receives
    profiles ||--|| notification_preferences : configures
    profiles ||--o{ admin_audit_logs : acts_in
```

## 2. Proposed Model Improvements

1. Added `domain_managers` (`domain_id`, `user_id`) so `domain_manager` permissions are enforced relationally in RLS rather than globally.
2. Added `user_content_card_reads` (`user_id`, `card_id`, `read_at`) to track content card reading separately from task submissions.
3. Added `user_domain_stats` (`user_id`, `domain_id`, `domain_xp`, `tasks_completed`) for fast domain leaderboards and `min_xp` level-unlock checks.
4. Added `competition_tasks` (`competition_id`, `task_id`, `points_multiplier`) so competitions cleanly reuse dynamic tasks.

## 3. Core Enums

- `app_role`: `'student' | 'evaluator' | 'domain_manager' | 'event_manager' | 'training_admin' | 'super_admin'`
- `account_status`: `'invited' | 'active' | 'suspended' | 'deactivated'`
- `publish_status`: `'draft' | 'published' | 'coming_soon' | 'archived'`
- `level_unlock_rule`: `'always_open' | 'previous_level_completed' | 'min_xp'`
- `task_type`: `'reading' | 'quiz' | 'github_task' | 'code_challenge' | 'project' | 'interactive_game' | 'timed_challenge'`
- `evaluation_mode`: `'auto' | 'manual' | 'hybrid'`
- `submission_format`: `'none' | 'github_url' | 'file_upload' | 'text' | 'quiz_answers' | 'url_and_notes'`
- `submission_status`: `'pending' | 'under_review' | 'approved' | 'rejected' | 'superseded'`
- `xp_event_type`: `'task_completion' | 'first_blood_bonus' | 'competition_reward' | 'achievement_bonus' | 'admin_adjustment'`

## 4. Table Specifications

### Identity, Roles & Cohorts
| Table | Purpose | Key Columns & Types | Keys, Constraints & Indexes |
| :--- | :--- | :--- | :--- |
| `profiles` | User profile & account state (1:1 `auth.users`) | `id` uuid, `email` text, `username` text, `full_name` text, `avatar_url` text, `github_handle` text, `bio` text, `status` account_status, `created_at`, `updated_at` | PK `id` FK `auth.users(id) ON DELETE CASCADE`; `UNIQUE(email)`, `UNIQUE(username)`; IDX `(status)` |
| `user_roles` | Additive RBAC role assignments | `id` uuid, `user_id` uuid, `role` app_role, `granted_by` uuid, `created_at` | PK `id`; FK `user_id -> profiles(id)`; `UNIQUE(user_id, role)`; IDX `(user_id)` |
| `cohorts` | Student batches/cohorts | `id` uuid, `name` text, `slug` text, `description` text, `start_date` date, `end_date` date, `is_active` bool, `created_by` uuid, `created_at` | PK `id`; `UNIQUE(slug)`; CHECK `end_date IS NULL OR end_date >= start_date` |
| `cohort_members` | Student-to-cohort membership | `cohort_id` uuid, `user_id` uuid, `joined_at` | PK `(cohort_id, user_id)`; FKs `ON DELETE CASCADE`; IDX `(user_id)` |

### Learning Content Hierarchy
| Table | Purpose | Key Columns & Types | Keys, Constraints & Indexes |
| :--- | :--- | :--- | :--- |
| `domains` | Dynamic learning domains | `id` uuid, `slug` text, `title` text, `description` text, `cover_image_url` text, `status` publish_status, `sort_order` int, `created_by` uuid, `published_at`, `created_at`, `updated_at` | PK `id`; `UNIQUE(slug)`; IDX `(status, sort_order)` |
| `domain_managers` | Scopes `domain_manager` to specific domains | `domain_id` uuid, `user_id` uuid, `assigned_by` uuid, `created_at` | PK `(domain_id, user_id)`; FKs `ON DELETE CASCADE`; IDX `(user_id)` |
| `levels` | Ordered levels within a domain | `id` uuid, `domain_id` uuid, `level_number` int, `slug` text, `title` text, `description` text, `unlock_rule` level_unlock_rule, `min_domain_xp` int, `status` publish_status, `sort_order` int | PK `id`; FK `domain_id -> domains(id)`; `UNIQUE(domain_id, level_number)`, `UNIQUE(domain_id, slug)`; CHECK `min_domain_xp >= 0` |
| `content_cards` | Instructional cards (separate from tasks) | `id` uuid, `level_id` uuid, `slug` text, `title` text, `summary` text, `body_mdx` text, `card_type` text, `media_urls` jsonb, `external_links` jsonb, `estimated_minutes` int, `status` publish_status, `sort_order` int, `published_at`, `updated_at` | PK `id`; FK `level_id -> levels(id)`; `UNIQUE(level_id, slug)`; IDX `(level_id, status, sort_order)` |
| `user_content_card_reads` | Tracks student card reads | `user_id` uuid, `card_id` uuid, `read_at` timestamptz | PK `(user_id, card_id)`; FKs `ON DELETE CASCADE` |
| `tasks` | Practical assessments & challenges | `id` uuid, `level_id` uuid, `slug` text, `title` text, `summary` text, `task_type` task_type, `evaluation_mode` evaluation_mode, `submission_format` submission_format, `xp_reward` int, `first_blood_bonus_xp` int, `is_first_blood_eligible` bool, `difficulty` text, `available_from` timestamptz, `deadline_at` timestamptz, `current_version_id` uuid, `status` publish_status, `sort_order` int, `published_at`, `updated_at` | PK `id`; FK `level_id -> levels(id)`; `UNIQUE(level_id, slug)`; CHECK `xp_reward >= 0 AND first_blood_bonus_xp >= 0`; CHECK `deadline_at IS NULL OR available_from IS NULL OR deadline_at > available_from`; IDX `(level_id, status, sort_order)` |
| `task_versions` | Immutable published snapshots of task specs | `id` uuid, `task_id` uuid, `version_number` int, `instructions_md` text, `objectives_md` text, `completion_criteria_md` text, `hints_md` text, `verification_config` jsonb, `xp_reward` int, `first_blood_bonus_xp` int, `created_by` uuid, `created_at` | PK `id`; FK `task_id -> tasks(id)`; `UNIQUE(task_id, version_number)` |
| `task_steps` | Normalized subtasks (never JSON arrays) | `id` uuid, `task_id` uuid, `task_version_id` uuid, `step_number` int, `title` text, `instructions_md` text, `is_required` bool | PK `id`; FKs `task_id`, `task_version_id`; `UNIQUE(task_version_id, step_number)` |
| `task_prerequisites` | Task dependency DAG | `task_id` uuid, `prerequisite_task_id` uuid, `prerequisite_type` text | PK `(task_id, prerequisite_task_id)`; CHECK `task_id <> prerequisite_task_id`; Trigger prevents cycles |
| `task_resources` | Curated external links/refs per task | `id` uuid, `task_id` uuid, `title` text, `resource_type` text, `url` text, `sort_order` int | PK `id`; FK `task_id -> tasks(id) ON DELETE CASCADE` |

### Progress, Submissions & Evaluation
| Table | Purpose | Key Columns & Types | Keys, Constraints & Indexes |
| :--- | :--- | :--- | :--- |
| `user_task_progress` | Per-student task state | `id` uuid, `user_id` uuid, `task_id` uuid, `status` text, `started_at`, `completed_at`, `last_activity_at` | PK `id`; `UNIQUE(user_id, task_id)`; IDX `(user_id, status)` |
| `step_completions` | Subtask completion checklist | `user_id` uuid, `task_step_id` uuid, `completed_at` | PK `(user_id, task_step_id)`; FKs `ON DELETE CASCADE` |
| `submissions` | Student evidence & attempts | `id` uuid, `user_id` uuid, `task_id` uuid, `task_version_id` uuid, `competition_id` uuid, `submission_format` submission_format, `github_url` text, `submission_text` text, `attachment_paths` text[], `payload` jsonb, `status` submission_status, `attempt_number` int, `idempotency_key` text, `submitted_at`, `evaluated_at` | PK `id`; `UNIQUE(user_id, idempotency_key)`; Partial `UNIQUE(user_id, task_id) WHERE status IN ('pending','under_review')`; Partial `UNIQUE(user_id, task_id) WHERE status = 'approved'`; IDX `(status, submitted_at)` |
| `submission_reviews` | Immutable review audit trail | `id` uuid, `submission_id` uuid, `reviewer_id` uuid, `decision` text, `feedback_md` text, `rubric_scores` jsonb, `created_at` | PK `id`; FK `submission_id -> submissions(id)`; IDX `(submission_id, created_at DESC)` |

### Gamification, Competitions, Notifications & Audit
| Table | Purpose | Key Columns & Types | Keys, Constraints & Indexes |
| :--- | :--- | :--- | :--- |
| `xp_ledger` | Immutable append-only XP log | `id` uuid, `user_id` uuid, `domain_id` uuid, `task_id` uuid, `submission_id` uuid, `competition_id` uuid, `event_type` xp_event_type, `xp_delta` int, `idempotency_key` text, `metadata` jsonb, `created_by` uuid, `created_at` | PK `id`; `UNIQUE(idempotency_key)`; CHECK `xp_delta <> 0`; IDX `(user_id, created_at DESC)` |
| `challenge_winners` | Atomic First Blood registry | `id` uuid, `task_id` uuid, `user_id` uuid, `submission_id` uuid, `win_type` text, `awarded_xp` int, `awarded_at` | PK `id`; **`UNIQUE(task_id, win_type)`** (prevents race conditions) |
| `user_stats` | Global & weekly leaderboard projection | `user_id` uuid, `total_xp` int, `weekly_xp` int, `weekly_reset_at` timestamptz, `tasks_completed` int, `first_blood_count` int, `current_streak_days` int, `longest_streak_days` int, `last_active_date` date, `updated_at` | PK `user_id`; IDX `(total_xp DESC, updated_at ASC)`, `(weekly_xp DESC, updated_at ASC)` |
| `user_domain_stats` | Per-domain XP projection | `user_id` uuid, `domain_id` uuid, `domain_xp` int, `tasks_completed` int, `updated_at` | PK `(user_id, domain_id)`; IDX `(domain_id, domain_xp DESC)` |
| `achievements` | Configurable achievement definitions | `id` uuid, `slug` text, `title` text, `description` text, `badge_icon_url` text, `category` text, `rule_type` text, `rule_config` jsonb, `xp_bonus` int, `is_active` bool | PK `id`; `UNIQUE(slug)` |
| `user_achievements` | Unlocked student badges | `user_id` uuid, `achievement_id` uuid, `awarded_at` | PK `(user_id, achievement_id)` |
| `competitions` | Scheduled training competitions | `id` uuid, `slug` text, `title` text, `description` text, `rules_md` text, `status` text, `starts_at` timestamptz, `ends_at` timestamptz, `reward_config` jsonb, `created_by` uuid, `published_at` | PK `id`; `UNIQUE(slug)`; CHECK `ends_at > starts_at` |
| `competition_tasks` | Tasks included in a competition | `competition_id` uuid, `task_id` uuid, `points_multiplier` numeric(4,2), `sort_order` int | PK `(competition_id, task_id)` |
| `competition_participants` | Competition enrollment & standings | `competition_id` uuid, `user_id` uuid, `score` int, `rank` int, `joined_at` | PK `(competition_id, user_id)`; IDX `(competition_id, score DESC)` |
| `announcements` | Targeted platform/cohort announcements | `id` uuid, `title` text, `body_md` text, `target_type` text, `target_cohort_id` uuid, `target_user_id` uuid, `priority` text, `published_by` uuid, `published_at`, `expires_at` | PK `id`; IDX `(published_at DESC)` |
| `notifications` | User in-app notifications | `id` uuid, `user_id` uuid, `event_type` text, `title` text, `body` text, `action_url` text, `entity_type` text, `entity_id` uuid, `is_read` bool, `read_at`, `created_at` | PK `id`; Partial IDX `(user_id, created_at DESC) WHERE is_read = false` |
| `notification_preferences` | Per-user notification opt-in/out | `user_id` uuid, `in_app_enabled` bool, `domain_published` bool, `task_published` bool, `submission_reviewed` bool, `achievement_unlocked` bool, `competition_updates` bool, `announcements` bool, `updated_at` | PK `user_id` |
| `admin_audit_logs` | Immutable privileged action log | `id` uuid, `actor_id` uuid, `actor_role` app_role, `action` text, `entity_type` text, `entity_id` uuid, `before_state` jsonb, `after_state` jsonb, `ip_address` inet, `user_agent` text, `request_id` text, `created_at` | PK `id`; IDX `(created_at DESC)`, `(entity_type, entity_id)` |

## 5. Key SQL Patterns & Transaction Boundaries

### Atomic Submission Approval, Idempotent XP & First Blood
```sql
-- Executed inside SECURITY DEFINER function evaluate_submission(...)
-- 1. Lock submission row to prevent concurrent double-review
SELECT s.*, t.xp_reward, t.first_blood_bonus_xp, t.is_first_blood_eligible, l.domain_id
INTO v_sub
FROM public.submissions s
JOIN public.tasks t ON t.id = s.task_id
JOIN public.levels l ON l.id = t.level_id
WHERE s.id = p_submission_id
FOR UPDATE;

-- 2. Record immutable review & update submission status
-- 3. Idempotent base XP grant (ON CONFLICT DO NOTHING)
INSERT INTO public.xp_ledger (
  user_id, domain_id, task_id, submission_id, event_type, xp_delta, idempotency_key, created_by
) VALUES (
  v_sub.user_id, v_sub.domain_id, v_sub.task_id, v_sub.id, 'task_completion',
  v_sub.xp_reward, 'task_xp:' || v_sub.user_id || ':' || v_sub.task_id, p_reviewer_id
) ON CONFLICT (idempotency_key) DO NOTHING;

-- 4. Atomic First Blood claim (at most ONE winner per task)
IF v_sub.is_first_blood_eligible AND v_sub.first_blood_bonus_xp > 0 THEN
  INSERT INTO public.challenge_winners (task_id, user_id, submission_id, win_type, awarded_xp)
  VALUES (v_sub.task_id, v_sub.user_id, v_sub.id, 'first_blood', v_sub.first_blood_bonus_xp)
  ON CONFLICT (task_id, win_type) DO NOTHING
  RETURNING id INTO v_fb_id;

  IF v_fb_id IS NOT NULL THEN
    INSERT INTO public.xp_ledger (
      user_id, domain_id, task_id, submission_id, event_type, xp_delta, idempotency_key, created_by
    ) VALUES (
      v_sub.user_id, v_sub.domain_id, v_sub.task_id, v_sub.id, 'first_blood_bonus',
      v_sub.first_blood_bonus_xp, 'first_blood:' || v_sub.task_id, p_reviewer_id
    ) ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
END IF;
-- 5. Update user_stats, user_domain_stats, user_task_progress, and insert notification
```

### Data Lifecycle & Archival Strategy
- **Soft Archival**: Domains, levels, content cards, tasks, and competitions transition to `status = 'archived'` rather than `DELETE`, preserving historical `xp_ledger`, `task_versions`, and `submissions`.
- **Immutable Audit & Ledger**: `xp_ledger`, `submission_reviews`, and `admin_audit_logs` prohibit `UPDATE` and `DELETE`.
- **Account Deactivation**: `profiles.status = 'deactivated'` preserves historical leaderboard/audit integrity while revoking all active sessions and RLS access.
