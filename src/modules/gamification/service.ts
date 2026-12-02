import type { Pool } from "pg";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";

/**
 * Returns First Blood status and winner info for a task.
 */
export async function getTaskFirstBlood(userId: string, taskId: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const taskRes = await client.query<{
        is_first_blood_eligible: boolean;
        first_blood_bonus_xp: number;
      }>(`SELECT is_first_blood_eligible, first_blood_bonus_xp FROM public.tasks WHERE id = $1`, [
        taskId,
      ]);
      const task = taskRes.rows[0];
      if (!task) {
        throw new AppError("NOT_FOUND", "Task not found.");
      }

      const winRes = await client.query(
        `SELECT cw.user_id, cw.submission_id, cw.awarded_xp, cw.awarded_at,
                p.username, p.full_name
         FROM public.challenge_winners cw
         JOIN public.public_profiles p ON p.id = cw.user_id
         WHERE cw.task_id = $1 AND cw.win_type = 'first_blood'`,
        [taskId]
      );

      const winner = winRes.rows[0] ?? null;
      return {
        eligible: task.is_first_blood_eligible && task.first_blood_bonus_xp > 0,
        bonus_xp: task.first_blood_bonus_xp,
        claimed: Boolean(winner),
        winner,
      };
    },
    pool
  );
}

/**
 * Lists personal XP ledger entries with cursor pagination.
 */
export async function getMyXpLedger(
  userId: string,
  options?: { domainId?: string; cursor?: string; limit?: number },
  pool?: Pool
) {
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  return withUserContext(
    userId,
    async (client) => {
      const params: unknown[] = [userId];
      const filters = [`xl.user_id = $1`];

      if (options?.domainId) {
        params.push(options.domainId);
        filters.push(`xl.domain_id = $${params.length}`);
      }
      if (options?.cursor) {
        params.push(options.cursor);
        filters.push(`xl.created_at < $${params.length}::timestamptz`);
      }

      params.push(limit + 1);
      const res = await client.query<{
        id: string;
        domain_id: string | null;
        domain_title: string | null;
        task_id: string | null;
        task_title: string | null;
        event_type: string;
        xp_delta: number;
        metadata: Record<string, unknown>;
        created_at: string;
      }>(
        `SELECT xl.id, xl.domain_id, d.title AS domain_title, xl.task_id, t.title AS task_title,
                xl.event_type, xl.xp_delta, xl.metadata, xl.created_at
         FROM public.xp_ledger xl
         LEFT JOIN public.domains d ON d.id = xl.domain_id
         LEFT JOIN public.tasks t ON t.id = xl.task_id
         WHERE ${filters.join(" AND ")}
         ORDER BY xl.created_at DESC
         LIMIT $${params.length}`,
        params
      );

      const hasMore = res.rows.length > limit;
      const items = hasMore ? res.rows.slice(0, limit) : res.rows;
      const nextCursor = hasMore ? (items[items.length - 1]?.created_at ?? null) : null;

      return { items, next_cursor: nextCursor };
    },
    pool
  );
}

/**
 * Queries global or weekly leaderboard with optional cohort filtering and caller rank.
 */
export async function getGlobalOrWeeklyLeaderboard(
  userId: string,
  mode: "global" | "weekly",
  options?: { cohortId?: string; page?: number; limit?: number },
  pool?: Pool
) {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  const offset = (page - 1) * limit;
  const orderCol = mode === "weekly" ? "us.weekly_xp" : "us.total_xp";

  return withUserContext(
    userId,
    async (client) => {
      const cohortJoin = options?.cohortId
        ? `JOIN public.cohort_members cm ON cm.user_id = p.id AND cm.cohort_id = $1`
        : "";
      const params: unknown[] = options?.cohortId ? [options.cohortId] : [];

      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total
         FROM public.user_stats us
         JOIN public.public_profiles p ON p.id = us.user_id
         ${cohortJoin}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      const listParams = [...params, limit, offset];
      const entriesRes = await client.query(
        `SELECT ROW_NUMBER() OVER (ORDER BY ${orderCol} DESC, us.updated_at ASC)::int AS rank,
                p.id AS user_id, p.username, p.full_name, p.avatar_url,
                us.total_xp, us.weekly_xp, us.tasks_completed, us.first_blood_count,
                us.current_streak_days
         FROM public.user_stats us
         JOIN public.public_profiles p ON p.id = us.user_id
         ${cohortJoin}
         ORDER BY ${orderCol} DESC, us.updated_at ASC
         LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
        listParams
      );

      const rankParams = options?.cohortId ? [options.cohortId, userId] : [userId];
      const myRankRes = await client.query(
        `WITH ranked AS (
           SELECT p.id AS user_id,
                  ROW_NUMBER() OVER (ORDER BY ${orderCol} DESC, us.updated_at ASC)::int AS rank,
                  us.total_xp, us.weekly_xp
           FROM public.user_stats us
           JOIN public.public_profiles p ON p.id = us.user_id
           ${cohortJoin}
         )
         SELECT * FROM ranked WHERE user_id = $${rankParams.length}`,
        rankParams
      );

      return {
        entries: entriesRes.rows,
        my_rank: myRankRes.rows[0] ?? null,
        resets_at: mode === "weekly" ? "Monday 00:00 Asia/Kolkata" : undefined,
        pagination: {
          page,
          limit,
          total,
          has_more: offset + entriesRes.rows.length < total,
        },
      };
    },
    pool
  );
}

/**
 * Queries domain-specific XP leaderboard.
 */
export async function getDomainLeaderboard(
  userId: string,
  domainId: string,
  options?: { page?: number; limit?: number },
  pool?: Pool
) {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  const offset = (page - 1) * limit;

  return withUserContext(
    userId,
    async (client) => {
      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total
         FROM public.user_domain_stats uds
         JOIN public.public_profiles p ON p.id = uds.user_id
         WHERE uds.domain_id = $1`,
        [domainId]
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      const entriesRes = await client.query(
        `SELECT ROW_NUMBER() OVER (ORDER BY uds.domain_xp DESC, uds.updated_at ASC)::int AS rank,
                p.id AS user_id, p.username, p.full_name, p.avatar_url,
                uds.domain_xp, uds.tasks_completed
         FROM public.user_domain_stats uds
         JOIN public.public_profiles p ON p.id = uds.user_id
         WHERE uds.domain_id = $1
         ORDER BY uds.domain_xp DESC, uds.updated_at ASC
         LIMIT $2 OFFSET $3`,
        [domainId, limit, offset]
      );

      const myRankRes = await client.query(
        `WITH ranked AS (
           SELECT p.id AS user_id,
                  ROW_NUMBER() OVER (ORDER BY uds.domain_xp DESC, uds.updated_at ASC)::int AS rank,
                  uds.domain_xp
           FROM public.user_domain_stats uds
           JOIN public.public_profiles p ON p.id = uds.user_id
           WHERE uds.domain_id = $1
         )
         SELECT * FROM ranked WHERE user_id = $2`,
        [domainId, userId]
      );

      return {
        entries: entriesRes.rows,
        my_rank: myRankRes.rows[0] ?? null,
        pagination: {
          page,
          limit,
          total,
          has_more: offset + entriesRes.rows.length < total,
        },
      };
    },
    pool
  );
}

/**
 * Lists active achievements along with caller unlock status.
 */
export async function listAchievementsForUser(userId: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const res = await client.query(
        `SELECT a.id, a.slug, a.title, a.description, a.badge_icon_url, a.category,
                a.rule_type, a.xp_bonus, ua.awarded_at
         FROM public.achievements a
         LEFT JOIN public.user_achievements ua
           ON ua.achievement_id = a.id AND ua.user_id = $1
         WHERE a.is_active = true
         ORDER BY a.xp_bonus ASC, a.created_at ASC`,
        [userId]
      );
      return res.rows;
    },
    pool
  );
}
