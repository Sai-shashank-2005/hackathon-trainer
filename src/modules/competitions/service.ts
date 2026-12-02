import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { requireRole, type ActiveUserContext } from "@/modules/iam";

export const CreateCompetitionSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  rules_md: z.string().optional(),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  task_ids: z.array(z.string().uuid()).min(1),
  reward_config: z.record(z.string(), z.unknown()).default({}),
});

export const UpdateCompetitionSchema = z.strictObject({
  title: z.string().trim().min(2).max(160).optional(),
  status: z
    .enum(["draft", "scheduled", "active", "ended", "results_published", "archived"])
    .optional(),
  starts_at: z.string().datetime().optional(),
  ends_at: z.string().datetime().optional(),
});

export async function listCompetitions(
  userId: string,
  options?: { status?: string; page?: number; limit?: number },
  pool?: Pool
) {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  const offset = (page - 1) * limit;

  return withUserContext(
    userId,
    async (client) => {
      const params: unknown[] = [];
      const whereClause = options?.status
        ? (params.push(options.status), `WHERE c.status = $1`)
        : "";

      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total FROM public.competitions c ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      params.push(userId, limit, offset);
      const rowsRes = await client.query(
        `SELECT c.*,
                (SELECT count(*)::int FROM public.competition_participants cp WHERE cp.competition_id = c.id) AS participant_count,
                EXISTS (
                  SELECT 1 FROM public.competition_participants cp
                  WHERE cp.competition_id = c.id AND cp.user_id = $${params.length - 2}
                ) AS is_joined
         FROM public.competitions c
         ${whereClause}
         ORDER BY c.starts_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      return {
        items: rowsRes.rows,
        pagination: { page, limit, total, has_more: offset + rowsRes.rows.length < total },
      };
    },
    pool
  );
}

export async function getCompetitionBySlug(userId: string, slug: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const compRes = await client.query(
        `SELECT c.*,
                EXISTS (
                  SELECT 1 FROM public.competition_participants cp
                  WHERE cp.competition_id = c.id AND cp.user_id = $1
                ) AS is_joined
         FROM public.competitions c WHERE c.slug = $2`,
        [userId, slug]
      );
      const competition = compRes.rows[0];
      if (!competition) throw new AppError("NOT_FOUND", "Competition not found.");

      const tasksRes = await client.query(
        `SELECT ct.task_id, ct.points_multiplier, ct.sort_order, t.title, t.xp_reward
         FROM public.competition_tasks ct
         JOIN public.tasks t ON t.id = ct.task_id
         WHERE ct.competition_id = $1
         ORDER BY ct.sort_order ASC`,
        [competition.id]
      );
      const standingsRes = await client.query(
        `SELECT ROW_NUMBER() OVER (ORDER BY cp.score DESC, cp.joined_at ASC)::int AS rank,
                cp.user_id, cp.score, cp.joined_at, pp.full_name, pp.username
         FROM public.competition_participants cp
         LEFT JOIN public.public_profiles pp ON pp.id = cp.user_id
         WHERE cp.competition_id = $1
         ORDER BY cp.score DESC, cp.joined_at ASC`,
        [competition.id]
      );

      return {
        competition,
        tasks: tasksRes.rows,
        standings: standingsRes.rows,
      };
    },
    pool
  );
}

export async function joinCompetition(userId: string, competitionId: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const compRes = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM public.competitions WHERE id = $1`,
        [competitionId]
      );
      const comp = compRes.rows[0];
      if (!comp) throw new AppError("NOT_FOUND", "Competition not found.");
      if (!["scheduled", "active"].includes(comp.status)) {
        throw new AppError("UNPROCESSABLE_ENTITY", "Competition is not open for enrollment.");
      }

      const existing = await client.query(
        `SELECT * FROM public.competition_participants WHERE competition_id = $1 AND user_id = $2`,
        [competitionId, userId]
      );
      if (existing.rows[0]) {
        throw new AppError("CONFLICT", "You have already joined this competition.");
      }

      const res = await client.query(
        `INSERT INTO public.competition_participants (competition_id, user_id)
         VALUES ($1, $2) RETURNING *`,
        [competitionId, userId]
      );
      return res.rows[0];
    },
    pool
  );
}

export async function createCompetition(
  ctx: ActiveUserContext,
  input: z.infer<typeof CreateCompetitionSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["event_manager", "training_admin", "super_admin"]);
  if (new Date(input.ends_at) <= new Date(input.starts_at)) {
    throw new AppError("VALIDATION_ERROR", "ends_at must be after starts_at.");
  }

  return withUserContext(
    ctx.userId,
    async (client) => {
      try {
        const res = await client.query<{ id: string }>(
          `INSERT INTO public.competitions (
             slug, title, description, rules_md, status, starts_at, ends_at, reward_config, created_by
           ) VALUES ($1, $2, $3, $4, 'scheduled', $5::timestamptz, $6::timestamptz, $7::jsonb, $8)
           RETURNING *`,
          [
            input.slug,
            input.title,
            input.description ?? null,
            input.rules_md ?? null,
            input.starts_at,
            input.ends_at,
            JSON.stringify(input.reward_config),
            ctx.userId,
          ]
        );
        const comp = res.rows[0]!;

        for (let i = 0; i < input.task_ids.length; i++) {
          await client.query(
            `INSERT INTO public.competition_tasks (competition_id, task_id, sort_order)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [comp.id, input.task_ids[i], i + 1]
          );
        }

        const actorRole = ctx.roles.includes("super_admin")
          ? "super_admin"
          : ctx.roles.includes("training_admin")
            ? "training_admin"
            : "event_manager";

        await client.query(
          `SELECT public.record_audit_log($1::public.app_role, 'competition.created', 'competition', $2, NULL, $3::jsonb, NULL)`,
          [
            actorRole,
            comp.id,
            JSON.stringify({ slug: input.slug, task_count: input.task_ids.length }),
          ]
        );

        return comp;
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Competition slug already exists.");
        }
        throw err;
      }
    },
    pool
  );
}

export async function updateCompetition(
  ctx: ActiveUserContext,
  competitionId: string,
  input: z.infer<typeof UpdateCompetitionSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["event_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const entries = Object.entries(input).filter(([, v]) => v !== undefined);
      if (entries.length === 0) throw new AppError("VALIDATION_ERROR", "No fields provided.");

      const sets = entries.map(([col], idx) =>
        col === "starts_at" || col === "ends_at"
          ? `${col} = $${idx + 2}::timestamptz`
          : `${col} = $${idx + 2}`
      );
      if (input.status === "results_published") {
        sets.push(`published_at = COALESCE(published_at, now())`);
      }

      const res = await client.query(
        `UPDATE public.competitions SET ${sets.join(", ")} WHERE id = $1 RETURNING *`,
        [competitionId, ...entries.map(([, v]) => v)]
      );
      if (!res.rows[0]) throw new AppError("NOT_FOUND", "Competition not found.");

      const actorRole = ctx.roles.includes("super_admin")
        ? "super_admin"
        : ctx.roles.includes("training_admin")
          ? "training_admin"
          : "event_manager";

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'competition.updated', 'competition', $2, NULL, $3::jsonb, NULL)`,
        [actorRole, competitionId, JSON.stringify(input)]
      );

      return res.rows[0];
    },
    pool
  );
}
