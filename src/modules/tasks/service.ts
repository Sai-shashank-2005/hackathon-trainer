import type { Pool, PoolClient } from "pg";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";

export async function checkTaskAccessAndPrerequisites(
  client: PoolClient,
  userId: string,
  taskId: string
): Promise<{
  unlocked: boolean;
  lockReason: string | null;
  unmetRequiredPrereqs: Array<{ id: string; title: string }>;
}> {
  const taskLocRes = await client.query<{
    domain_id: string;
    domain_status: string;
    level_id: string;
    level_number: number;
    unlock_rule: string;
    min_domain_xp: number;
  }>(
    `SELECT d.id AS domain_id, d.status AS domain_status, l.id AS level_id, l.level_number,
            l.unlock_rule, l.min_domain_xp
     FROM public.tasks t
     JOIN public.levels l ON l.id = t.level_id
     JOIN public.domains d ON d.id = l.domain_id
     WHERE t.id = $1 AND t.status = 'published'`,
    [taskId]
  );

  const loc = taskLocRes.rows[0];
  if (!loc) {
    throw new AppError("NOT_FOUND", "Task not found.");
  }
  if (loc.domain_status !== "published") {
    return {
      unlocked: false,
      lockReason: "This domain is not published yet.",
      unmetRequiredPrereqs: [],
    };
  }

  if (loc.unlock_rule === "previous_level_completed" && loc.level_number > 1) {
    const prevIncomplete = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM public.tasks prev_t
       JOIN public.levels prev_l ON prev_l.id = prev_t.level_id
       LEFT JOIN public.user_task_progress utp
         ON utp.task_id = prev_t.id AND utp.user_id = $1
       WHERE prev_l.domain_id = $2
         AND prev_l.level_number = $3 - 1
         AND prev_t.status = 'published'
         AND COALESCE(utp.status, 'not_started') <> 'completed'`,
      [userId, loc.domain_id, loc.level_number]
    );

    if (Number(prevIncomplete.rows[0]?.count ?? 0) > 0) {
      return {
        unlocked: false,
        lockReason: `Complete Level ${loc.level_number - 1} to unlock this task.`,
        unmetRequiredPrereqs: [],
      };
    }
  } else if (loc.unlock_rule === "min_xp" && loc.min_domain_xp > 0) {
    const xpRes = await client.query<{ domain_xp: string }>(
      `SELECT COALESCE(SUM(t.xp_reward), 0)::text AS domain_xp
       FROM public.user_task_progress utp
       JOIN public.tasks t ON t.id = utp.task_id
       JOIN public.levels l ON l.id = t.level_id
       WHERE utp.user_id = $1 AND utp.status = 'completed' AND l.domain_id = $2`,
      [userId, loc.domain_id]
    );
    const domainXp = Number(xpRes.rows[0]?.domain_xp ?? 0);
    if (domainXp < loc.min_domain_xp) {
      return {
        unlocked: false,
        lockReason: `Earn at least ${loc.min_domain_xp} domain XP to unlock this task.`,
        unmetRequiredPrereqs: [],
      };
    }
  }

  const prereqRes = await client.query<{ id: string; title: string }>(
    `SELECT pt.id, pt.title
     FROM public.task_prerequisites tp
     JOIN public.tasks pt ON pt.id = tp.prerequisite_task_id
     LEFT JOIN public.user_task_progress utp ON utp.task_id = pt.id AND utp.user_id = $1
     WHERE tp.task_id = $2
       AND tp.prerequisite_type = 'required'
       AND COALESCE(utp.status, 'not_started') <> 'completed'`,
    [userId, taskId]
  );

  if (prereqRes.rows.length > 0) {
    return {
      unlocked: false,
      lockReason: `Complete prerequisite task(s): ${prereqRes.rows.map((r) => r.title).join(", ")}`,
      unmetRequiredPrereqs: prereqRes.rows,
    };
  }

  return { unlocked: true, lockReason: null, unmetRequiredPrereqs: [] };
}

/**
 * Fetches full Task Workspace payload; rejects with 403 FORBIDDEN when level or required prerequisites are locked.
 */
export async function getTaskWorkspace(
  userId: string,
  taskId: string,
  options?: { allowLockedPreview?: boolean },
  pool?: Pool
) {
  return withUserContext(
    userId,
    async (client) => {
      const taskRes = await client.query<{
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
        difficulty: string;
        available_from: string | null;
        deadline_at: string | null;
        current_version_id: string | null;
        status: string;
        domain_slug: string;
        domain_title: string;
        level_number: number;
        level_title: string;
      }>(
        `SELECT t.id, t.level_id, t.slug, t.title, t.summary, t.task_type, t.evaluation_mode,
                t.submission_format, t.xp_reward, t.first_blood_bonus_xp, t.is_first_blood_eligible,
                t.difficulty, t.available_from, t.deadline_at, t.current_version_id, t.status,
                d.slug AS domain_slug, d.title AS domain_title,
                l.level_number, l.title AS level_title
         FROM public.tasks t
         JOIN public.levels l ON l.id = t.level_id
         JOIN public.domains d ON d.id = l.domain_id
         WHERE t.id = $1 AND t.status = 'published'`,
        [taskId]
      );

      const task = taskRes.rows[0];
      if (!task) {
        throw new AppError("NOT_FOUND", "Task not found.");
      }

      const access = await checkTaskAccessAndPrerequisites(client, userId, taskId);
      if (!access.unlocked && !options?.allowLockedPreview) {
        throw new AppError("FORBIDDEN", access.lockReason || "Task is locked.");
      }

      const versionRes = task.current_version_id
        ? await client.query(
            `SELECT id, task_id, version_number, instructions_md, objectives_md,
                    completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp
             FROM public.task_versions WHERE id = $1`,
            [task.current_version_id]
          )
        : { rows: [] };

      const stepsRes = task.current_version_id
        ? await client.query<{
            id: string;
            step_number: number;
            title: string;
            instructions_md: string | null;
            is_required: boolean;
            completed: boolean;
          }>(
            `SELECT ts.id, ts.step_number, ts.title, ts.instructions_md, ts.is_required,
                    EXISTS (
                      SELECT 1 FROM public.step_completions sc
                      WHERE sc.task_step_id = ts.id AND sc.user_id = $1
                    ) AS completed
             FROM public.task_steps ts
             WHERE ts.task_version_id = $2
             ORDER BY ts.step_number ASC`,
            [userId, task.current_version_id]
          )
        : { rows: [] };

      const resourcesRes = await client.query(
        `SELECT id, title, resource_type, url, sort_order
         FROM public.task_resources
         WHERE task_id = $1
         ORDER BY sort_order ASC`,
        [taskId]
      );

      const prereqsRes = await client.query(
        `SELECT tp.prerequisite_task_id AS id, pt.title, tp.prerequisite_type,
                COALESCE(utp.status, 'not_started') AS progress_status
         FROM public.task_prerequisites tp
         JOIN public.tasks pt ON pt.id = tp.prerequisite_task_id
         LEFT JOIN public.user_task_progress utp ON utp.task_id = pt.id AND utp.user_id = $1
         WHERE tp.task_id = $2`,
        [userId, taskId]
      );

      const progressRes = await client.query(
        `SELECT id, status, started_at, completed_at, last_activity_at
         FROM public.user_task_progress
         WHERE user_id = $1 AND task_id = $2`,
        [userId, taskId]
      );

      return {
        task,
        version: versionRes.rows[0] ?? null,
        steps: stepsRes.rows,
        resources: resourcesRes.rows,
        prerequisites: prereqsRes.rows,
        progress: progressRes.rows[0] ?? {
          status: "not_started",
          started_at: null,
          completed_at: null,
        },
        access,
      };
    },
    pool
  );
}
