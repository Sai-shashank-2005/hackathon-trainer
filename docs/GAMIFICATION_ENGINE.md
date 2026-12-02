# DEVQUEST — Gamification Engine

## 1. Core Principles

1. **Ledger-First Truth**: Every XP change is recorded as an immutable row in `xp_ledger`. Students have **zero write access** to `xp_ledger`, `user_stats`, `user_domain_stats`, or `challenge_winners`.
2. **Idempotency**: Every XP grant carries a deterministic `idempotency_key` enforced by `UNIQUE(idempotency_key)`:
   - Task completion: `task_xp:<user_id>:<task_id>`
   - First Blood bonus: `first_blood:<task_id>`
   - Competition reward: `comp_xp:<competition_id>:<user_id>:<rank_tier>`
   - Achievement bonus: `ach_xp:<user_id>:<achievement_id>`
   - Manual adjustment: `admin_adj:<idempotency_header>`
3. **Projections for Speed**: `user_stats` (total XP, weekly XP, streak, First Blood count) and `user_domain_stats` (domain XP) are updated atomically inside the same PostgreSQL transaction as `xp_ledger` inserts.

## 2. Atomic First Blood Allocation

First Blood rewards the **first valid (approved) submission** to an eligible task (`is_first_blood_eligible = true`).

### Concurrency Protection
Even if two evaluators approve two students simultaneously—or two students auto-complete at the exact same millisecond—PostgreSQL's unique constraint `UNIQUE (task_id, win_type)` on `challenge_winners` guarantees **exact-once** winner allocation:

1. `evaluate_submission()` locks the target `submissions` row (`FOR UPDATE`).
2. Attempts `INSERT INTO challenge_winners ... ON CONFLICT (task_id, win_type) DO NOTHING RETURNING id`.
3. Only the single transaction that gets `RETURNING id` inserts the `first_blood_bonus` row into `xp_ledger` and increments `user_stats.first_blood_count`.
4. All subsequent valid submissions receive normal `task_completion` XP only.

## 3. Leaderboards & Weekly Reset

- **Global Leaderboard**: `SELECT ... FROM user_stats JOIN profiles ... WHERE profiles.status = 'active' ORDER BY total_xp DESC, updated_at ASC`.
- **Weekly Leaderboard**: Same query ordered by `weekly_xp DESC, updated_at ASC`.
- **Domain Leaderboard**: `SELECT ... FROM user_domain_stats ... WHERE domain_id = $1 ORDER BY domain_xp DESC`.
- **Weekly Reset**: A scheduled `node-cron` background worker runs every **Monday at `00:00 Asia/Kolkata (IST)`**, resetting `user_stats.weekly_xp = 0` and updating `weekly_reset_at = now()` (historical XP remains preserved in `xp_ledger`).

## 4. Achievements & Streaks

- **Achievements**: Evaluated inside `evaluate_submission()` (or post-action RPC) against `achievements.rule_type` (`tasks_completed_count`, `first_blood_count`, `domain_completed`, `streak_days`, `competition_rank`). Inserts into `user_achievements` (`ON CONFLICT DO NOTHING`) and awards `xp_bonus` idempotently.
- **Streaks (Optional / Included)**: `user_stats.last_active_date` updates when a task is completed; if `last_active_date = CURRENT_DATE - 1`, increment `current_streak_days` (else reset to `1`), updating `longest_streak_days`.
