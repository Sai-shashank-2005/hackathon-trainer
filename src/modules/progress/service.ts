import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { checkTaskAccessAndPrerequisites } from "@/modules/tasks";

export const ToggleStepSchema = z.strictObject({
  completed: z.boolean(),
});

/**
 * Toggles subtask completion for the authenticated user and updates user_task_progress.
 */
export async function toggleTaskStep(
  userId: string,
  taskId: string,
  stepId: string,
  completed: boolean,
  pool?: Pool
) {
  return withUserContext(
    userId,
    async (client) => {
      const access = await checkTaskAccessAndPrerequisites(client, userId, taskId);
      if (!access.unlocked) {
        throw new AppError("FORBIDDEN", access.lockReason || "Task is locked.");
      }

      const stepRes = await client.query<{ id: string }>(
        `SELECT ts.id
         FROM public.task_steps ts
         JOIN public.tasks t ON t.id = ts.task_id
         WHERE ts.id = $1 AND ts.task_id = $2 AND t.current_version_id = ts.task_version_id`,
        [stepId, taskId]
      );
      if (!stepRes.rows[0]) {
        throw new AppError("NOT_FOUND", "Task step not found.");
      }

      if (completed) {
        await client.query(
          `INSERT INTO public.step_completions (user_id, task_step_id)
           VALUES ($1, $2)
           ON CONFLICT (user_id, task_step_id) DO NOTHING`,
          [userId, stepId]
        );
      } else {
        await client.query(
          `DELETE FROM public.step_completions
           WHERE user_id = $1 AND task_step_id = $2`,
          [userId, stepId]
        );
      }

      await client.query(
        `INSERT INTO public.user_task_progress (user_id, task_id, status, started_at, last_activity_at)
         VALUES ($1, $2, 'in_progress', now(), now())
         ON CONFLICT (user_id, task_id)
         DO UPDATE SET
           status = CASE
             WHEN public.user_task_progress.status IN ('not_started') THEN 'in_progress'
             ELSE public.user_task_progress.status
           END,
           started_at = COALESCE(public.user_task_progress.started_at, now()),
           last_activity_at = now()`,
        [userId, taskId]
      );

      const progressRes = await client.query(
        `SELECT id, status, started_at, completed_at, last_activity_at
         FROM public.user_task_progress
         WHERE user_id = $1 AND task_id = $2`,
        [userId, taskId]
      );

      return {
        step_id: stepId,
        completed,
        task_progress: progressRes.rows[0],
      };
    },
    pool
  );
}

/**
 * Returns student progress summary across published domains and recent tasks.
 */
export async function getMyProgressSummary(userId: string, domainId?: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const domainParams: unknown[] = [userId];
      let domainFilter = `d.status = 'published' AND d.is_onboarding = false`;
      if (domainId) {
        domainParams.push(domainId);
        domainFilter += ` AND d.id = $${domainParams.length}`;
      }

      const domainsRes = await client.query<{
        domain_id: string;
        slug: string;
        title: string;
        total_tasks: string;
        completed_tasks: string;
        cards_read: string;
        total_cards: string;
      }>(
        `SELECT d.id AS domain_id, d.slug, d.title,
                (SELECT count(*)::text FROM public.tasks t JOIN public.levels l ON l.id = t.level_id
                 WHERE l.domain_id = d.id AND t.status = 'published' AND l.status = 'published') AS total_tasks,
                (SELECT count(*)::text FROM public.user_task_progress utp
                 JOIN public.tasks t ON t.id = utp.task_id
                 JOIN public.levels l ON l.id = t.level_id
                 WHERE l.domain_id = d.id AND utp.user_id = $1 AND utp.status = 'completed') AS completed_tasks,
                (SELECT count(*)::text FROM public.user_content_card_reads r
                 JOIN public.content_cards cc ON cc.id = r.card_id
                 JOIN public.levels l ON l.id = cc.level_id
                 WHERE l.domain_id = d.id AND r.user_id = $1) AS cards_read,
                (SELECT count(*)::text FROM public.content_cards cc
                 JOIN public.levels l ON l.id = cc.level_id
                 WHERE l.domain_id = d.id AND cc.status = 'published' AND l.status = 'published') AS total_cards
         FROM public.domains d
         WHERE ${domainFilter}
         ORDER BY d.sort_order ASC`,
        domainParams
      );

      const recentRes = await client.query(
        `SELECT utp.task_id, t.title, t.xp_reward, d.slug AS domain_slug, utp.status,
                utp.started_at, utp.completed_at, utp.last_activity_at
         FROM public.user_task_progress utp
         JOIN public.tasks t ON t.id = utp.task_id
         JOIN public.levels l ON l.id = t.level_id
         JOIN public.domains d ON d.id = l.domain_id
         WHERE utp.user_id = $1
         ORDER BY utp.last_activity_at DESC
         LIMIT 10`,
        [userId]
      );

      return {
        domains: domainsRes.rows.map((r) => ({
          ...r,
          total_tasks: Number(r.total_tasks),
          completed_tasks: Number(r.completed_tasks),
          cards_read: Number(r.cards_read),
          total_cards: Number(r.total_cards),
        })),
        recent_tasks: recentRes.rows,
      };
    },
    pool
  );
}
