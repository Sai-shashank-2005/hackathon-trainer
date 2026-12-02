import type { Pool } from "pg";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";

export interface DomainRow {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  status: "draft" | "published" | "coming_soon" | "archived";
  is_onboarding: boolean;
  sort_order: number;
  published_at: string | null;
}

export interface LevelSummary {
  id: string;
  domain_id: string;
  level_number: number;
  slug: string;
  title: string;
  description: string | null;
  unlock_rule: "always_open" | "previous_level_completed" | "min_xp";
  min_domain_xp: number;
  status: string;
  unlocked: boolean;
  unlock_reason: string | null;
  cards: Array<{
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    card_type: string;
    estimated_minutes: number;
    is_read: boolean;
  }>;
  tasks: Array<{
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    task_type: string;
    evaluation_mode: string;
    submission_format: string;
    xp_reward: number;
    first_blood_bonus_xp: number;
    is_first_blood_eligible: boolean;
    progress_status: string;
  }>;
}

/**
 * Lists visible technical domains (excludes onboarding unless includeOnboarding=true).
 */
export async function listDomains(
  userId: string,
  options?: { status?: string; page?: number; limit?: number; includeOnboarding?: boolean },
  pool?: Pool
) {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  const offset = (page - 1) * limit;

  return withUserContext(
    userId,
    async (client) => {
      const filters: string[] = [];
      const params: unknown[] = [];

      if (!options?.includeOnboarding) {
        filters.push(`d.is_onboarding = false`);
      }
      if (options?.status) {
        params.push(options.status);
        filters.push(`d.status = $${params.length}`);
      }

      const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";

      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total FROM public.domains d ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      params.push(limit, offset);
      const rowsRes = await client.query<
        DomainRow & { total_tasks: string; completed_tasks: string }
      >(
        `SELECT d.id, d.slug, d.title, d.description, d.cover_image_url, d.status, d.is_onboarding,
                d.sort_order, d.published_at,
                (SELECT count(*)::text
                 FROM public.tasks t
                 JOIN public.levels l ON l.id = t.level_id
                 WHERE l.domain_id = d.id AND t.status = 'published' AND l.status = 'published') AS total_tasks,
                (SELECT count(*)::text
                 FROM public.user_task_progress utp
                 JOIN public.tasks t ON t.id = utp.task_id
                 JOIN public.levels l ON l.id = t.level_id
                 WHERE l.domain_id = d.id AND utp.user_id = $1 AND utp.status = 'completed') AS completed_tasks
         FROM public.domains d
         ${whereClause ? `${whereClause.replace(/\$\d+/g, (m) => `$${Number(m.slice(1)) + 1}`)}` : ""}
         ORDER BY d.sort_order ASC, d.created_at ASC
         LIMIT $${params.length} OFFSET $${params.length + 1}`,
        [userId, ...params]
      );

      return {
        items: rowsRes.rows.map((r) => ({
          ...r,
          total_tasks: Number(r.total_tasks),
          completed_tasks: Number(r.completed_tasks),
        })),
        pagination: {
          page,
          limit,
          total,
          has_more: offset + rowsRes.rows.length < total,
        },
      };
    },
    pool
  );
}

/**
 * Fetches domain details, ordered levels with computed unlock status, content cards, and tasks.
 */
export async function getDomainDetailBySlug(userId: string, slug: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const domainRes = await client.query<DomainRow>(
        `SELECT id, slug, title, description, cover_image_url, status, is_onboarding, sort_order, published_at
         FROM public.domains
         WHERE slug = $1`,
        [slug]
      );

      const domain = domainRes.rows[0];
      if (!domain) {
        throw new AppError("NOT_FOUND", `Domain "${slug}" not found.`);
      }

      if (domain.status === "coming_soon") {
        return {
          domain,
          domain_xp: 0,
          levels: [] as LevelSummary[],
        };
      }

      const xpRes = await client.query<{ domain_xp: string }>(
        `SELECT COALESCE(SUM(t.xp_reward), 0)::text AS domain_xp
         FROM public.user_task_progress utp
         JOIN public.tasks t ON t.id = utp.task_id
         JOIN public.levels l ON l.id = t.level_id
         WHERE utp.user_id = $1 AND utp.status = 'completed' AND l.domain_id = $2`,
        [userId, domain.id]
      );
      const domainXp = Number(xpRes.rows[0]?.domain_xp ?? 0);

      const levelsRes = await client.query<{
        id: string;
        domain_id: string;
        level_number: number;
        slug: string;
        title: string;
        description: string | null;
        unlock_rule: "always_open" | "previous_level_completed" | "min_xp";
        min_domain_xp: number;
        status: string;
      }>(
        `SELECT id, domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status
         FROM public.levels
         WHERE domain_id = $1 AND status = 'published'
         ORDER BY level_number ASC`,
        [domain.id]
      );

      const cardsRes = await client.query<{
        id: string;
        level_id: string;
        slug: string;
        title: string;
        summary: string | null;
        card_type: string;
        estimated_minutes: number;
        is_read: boolean;
      }>(
        `SELECT cc.id, cc.level_id, cc.slug, cc.title, cc.summary, cc.card_type, cc.estimated_minutes,
                EXISTS (
                  SELECT 1 FROM public.user_content_card_reads r
                  WHERE r.card_id = cc.id AND r.user_id = $1
                ) AS is_read
         FROM public.content_cards cc
         JOIN public.levels l ON l.id = cc.level_id
         WHERE l.domain_id = $2 AND cc.status = 'published'
         ORDER BY cc.sort_order ASC, cc.created_at ASC`,
        [userId, domain.id]
      );

      const tasksRes = await client.query<{
        id: string;
        level_id: string;
        slug: string;
        title: string;
        summary: string | null;
        task_type: string;
        evaluation_mode: string;
        submission_format: string;
        xp_reward: number;
        first_blood_bonus_xp: number;
        is_first_blood_eligible: boolean;
        progress_status: string;
      }>(
        `SELECT t.id, t.level_id, t.slug, t.title, t.summary, t.task_type, t.evaluation_mode,
                t.submission_format, t.xp_reward, t.first_blood_bonus_xp, t.is_first_blood_eligible,
                COALESCE(utp.status, 'not_started') AS progress_status
         FROM public.tasks t
         JOIN public.levels l ON l.id = t.level_id
         LEFT JOIN public.user_task_progress utp ON utp.task_id = t.id AND utp.user_id = $1
         WHERE l.domain_id = $2 AND t.status = 'published'
         ORDER BY t.sort_order ASC, t.created_at ASC`,
        [userId, domain.id]
      );

      const levels: LevelSummary[] = [];
      let prevCompleted = true;

      for (const lvl of levelsRes.rows) {
        const lvlCards = cardsRes.rows
          .filter((c) => c.level_id === lvl.id)
          .map((c) => {
            const rest = { ...c };
            delete (rest as { level_id?: string }).level_id;
            return rest as Omit<typeof c, "level_id">;
          });
        const lvlTasks = tasksRes.rows
          .filter((t) => t.level_id === lvl.id)
          .map((t) => {
            const rest = { ...t };
            delete (rest as { level_id?: string }).level_id;
            return rest as Omit<typeof t, "level_id">;
          });

        let unlocked = true;
        let unlockReason: string | null = null;

        if (lvl.unlock_rule === "previous_level_completed" && !prevCompleted) {
          unlocked = false;
          unlockReason = "Complete all tasks in the previous level to unlock.";
        } else if (lvl.unlock_rule === "min_xp" && domainXp < lvl.min_domain_xp) {
          unlocked = false;
          unlockReason = `Earn at least ${lvl.min_domain_xp} domain XP to unlock.`;
        }

        const allTasksDone =
          lvlTasks.length === 0 || lvlTasks.every((t) => t.progress_status === "completed");
        prevCompleted = allTasksDone;

        levels.push({
          ...lvl,
          unlocked,
          unlock_reason: unlockReason,
          cards: lvlCards,
          tasks: lvlTasks,
        });
      }

      return {
        domain,
        domain_xp: domainXp,
        levels,
      };
    },
    pool
  );
}
