import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { requireRole, type ActiveUserContext } from "@/modules/iam";

export const CreateDomainSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  cover_image_url: z.string().trim().url().optional(),
  status: z.enum(["draft", "published", "coming_soon", "archived"]).default("draft"),
  sort_order: z.number().int().default(0),
});

export const UpdateDomainSchema = z.strictObject({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  cover_image_url: z.string().trim().url().nullable().optional(),
  status: z.enum(["draft", "published", "coming_soon", "archived"]).optional(),
  sort_order: z.number().int().optional(),
});

export const AssignDomainManagersSchema = z.strictObject({
  user_ids: z.array(z.string().uuid()),
});

export const CreateLevelSchema = z.strictObject({
  level_number: z.number().int().min(1),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  unlock_rule: z.enum(["always_open", "previous_level_completed", "min_xp"]),
  min_domain_xp: z.number().int().min(0).default(0),
});

export const UpdateLevelSchema = z.strictObject({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  unlock_rule: z.enum(["always_open", "previous_level_completed", "min_xp"]).optional(),
  min_domain_xp: z.number().int().min(0).optional(),
  status: z.enum(["draft", "published", "coming_soon", "archived"]).optional(),
});

export const CreateContentCardSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().max(400).optional(),
  body_mdx: z.string().min(1),
  card_type: z.enum(["explanation", "tutorial", "reference", "video", "code_example"]),
  estimated_minutes: z.number().int().min(1).default(5),
});

export const UpdateContentCardSchema = z.strictObject({
  title: z.string().trim().min(2).max(160).optional(),
  summary: z.string().trim().max(400).optional(),
  body_mdx: z.string().min(1).optional(),
  status: z.enum(["draft", "published", "coming_soon", "archived"]).optional(),
});

export const CreateTaskSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().max(500).optional(),
  task_type: z.enum([
    "reading",
    "quiz",
    "github_task",
    "code_challenge",
    "project",
    "interactive_game",
    "timed_challenge",
  ]),
  evaluation_mode: z.enum(["auto", "manual", "hybrid"]),
  submission_format: z.enum([
    "none",
    "github_url",
    "file_upload",
    "text",
    "quiz_answers",
    "url_and_notes",
  ]),
  xp_reward: z.number().int().min(0),
  first_blood_bonus_xp: z.number().int().min(0).default(0),
  is_first_blood_eligible: z.boolean().default(false),
  instructions_md: z.string().min(1),
  objectives_md: z.string().optional(),
  completion_criteria_md: z.string().optional(),
});

export const UpdateTaskSchema = z.strictObject({
  title: z.string().trim().min(2).max(160).optional(),
  summary: z.string().trim().max(500).optional(),
  xp_reward: z.number().int().min(0).optional(),
  instructions_md: z.string().min(1).optional(),
  deadline_at: z.string().datetime().nullable().optional(),
});

export const PublishTaskSchema = z.strictObject({
  status: z.enum(["published", "archived"]),
});

export const ReplaceTaskStepsSchema = z.strictObject({
  steps: z.array(
    z.strictObject({
      step_number: z.number().int().min(1),
      title: z.string().trim().min(1).max(200),
      instructions_md: z.string().optional(),
      is_required: z.boolean().default(true),
    })
  ),
});

export const AddTaskResourceSchema = z.strictObject({
  title: z.string().trim().min(1).max(160),
  resource_type: z.enum(["doc", "video", "repo", "article", "tool"]),
  url: z.string().trim().url(),
  sort_order: z.number().int().default(0),
});

function getCurriculumActorRole(ctx: ActiveUserContext) {
  if (ctx.roles.includes("super_admin")) return "super_admin";
  if (ctx.roles.includes("training_admin")) return "training_admin";
  return "domain_manager";
}

async function assertManagesDomain(client: PoolClient, domainId: string) {
  const res = await client.query<{ ok: boolean }>(`SELECT app.manages_domain($1) AS ok`, [
    domainId,
  ]);
  if (!res.rows[0]?.ok) {
    throw new AppError("FORBIDDEN", "You are not authorized to manage this domain.");
  }
}

export async function createDomain(
  ctx: ActiveUserContext,
  input: z.infer<typeof CreateDomainSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      try {
        const res = await client.query(
          `INSERT INTO public.domains (slug, title, description, cover_image_url, status, sort_order, created_by, published_at)
           VALUES ($1, $2, $3, $4, $5::public.publish_status, $6, $7, CASE WHEN $5 = 'published' THEN now() ELSE NULL END)
           RETURNING *`,
          [
            input.slug,
            input.title,
            input.description ?? null,
            input.cover_image_url ?? null,
            input.status,
            input.sort_order,
            ctx.userId,
          ]
        );
        const domain = res.rows[0]!;
        await client.query(
          `SELECT public.record_audit_log($1::public.app_role, 'domain.created', 'domain', $2, NULL, $3::jsonb, NULL)`,
          [getCurriculumActorRole(ctx), domain.id, JSON.stringify({ slug: input.slug })]
        );
        return domain;
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Domain slug already exists.");
        }
        throw err;
      }
    },
    pool
  );
}

export async function updateDomain(
  ctx: ActiveUserContext,
  domainId: string,
  input: z.infer<typeof UpdateDomainSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      await assertManagesDomain(client, domainId);
      const entries = Object.entries(input).filter(([, v]) => v !== undefined);
      if (entries.length === 0) {
        throw new AppError("VALIDATION_ERROR", "At least one field must be provided.");
      }

      const sets = entries.map(([col], idx) =>
        col === "status" ? `${col} = $${idx + 2}::public.publish_status` : `${col} = $${idx + 2}`
      );
      if (input.status === "published") {
        sets.push(`published_at = COALESCE(published_at, now())`);
      }

      const res = await client.query(
        `UPDATE public.domains SET ${sets.join(", ")} WHERE id = $1 RETURNING *`,
        [domainId, ...entries.map(([, v]) => v)]
      );
      const domain = res.rows[0];
      if (!domain) {
        throw new AppError("NOT_FOUND", "Domain not found.");
      }

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'domain.updated', 'domain', $2, NULL, $3::jsonb, NULL)`,
        [getCurriculumActorRole(ctx), domainId, JSON.stringify(input)]
      );
      return domain;
    },
    pool
  );
}

export async function assignDomainManagers(
  ctx: ActiveUserContext,
  domainId: string,
  userIds: string[],
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const dRes = await client.query(`SELECT id FROM public.domains WHERE id = $1`, [domainId]);
      if (!dRes.rows[0]) {
        throw new AppError("NOT_FOUND", "Domain not found.");
      }

      await client.query(`DELETE FROM public.domain_managers WHERE domain_id = $1`, [domainId]);
      if (userIds.length > 0) {
        await client.query(
          `INSERT INTO public.domain_managers (domain_id, user_id, assigned_by)
           SELECT $1, unnest($2::uuid[]), $3
           ON CONFLICT DO NOTHING`,
          [domainId, userIds, ctx.userId]
        );
      }

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'domain.managers_assigned', 'domain', $2, NULL, $3::jsonb, NULL)`,
        [getCurriculumActorRole(ctx), domainId, JSON.stringify({ user_ids: userIds })]
      );

      return { manager_ids: userIds };
    },
    pool
  );
}

export async function createLevel(
  ctx: ActiveUserContext,
  domainId: string,
  input: z.infer<typeof CreateLevelSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      await assertManagesDomain(client, domainId);
      try {
        const res = await client.query(
          `INSERT INTO public.levels (domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6::public.level_unlock_rule, $7, 'published', $2)
           RETURNING *`,
          [
            domainId,
            input.level_number,
            input.slug,
            input.title,
            input.description ?? null,
            input.unlock_rule,
            input.min_domain_xp,
          ]
        );
        return res.rows[0];
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Level number or slug already exists in this domain.");
        }
        throw err;
      }
    },
    pool
  );
}

export async function updateLevel(
  ctx: ActiveUserContext,
  levelId: string,
  input: z.infer<typeof UpdateLevelSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const lvlRes = await client.query<{ domain_id: string }>(
        `SELECT domain_id FROM public.levels WHERE id = $1`,
        [levelId]
      );
      if (!lvlRes.rows[0]) throw new AppError("NOT_FOUND", "Level not found.");
      await assertManagesDomain(client, lvlRes.rows[0].domain_id);

      const entries = Object.entries(input).filter(([, v]) => v !== undefined);
      if (entries.length === 0) throw new AppError("VALIDATION_ERROR", "No fields provided.");

      const sets = entries.map(([col], idx) => {
        if (col === "status") return `${col} = $${idx + 2}::public.publish_status`;
        if (col === "unlock_rule") return `${col} = $${idx + 2}::public.level_unlock_rule`;
        return `${col} = $${idx + 2}`;
      });
      const res = await client.query(
        `UPDATE public.levels SET ${sets.join(", ")} WHERE id = $1 RETURNING *`,
        [levelId, ...entries.map(([, v]) => v)]
      );
      return res.rows[0];
    },
    pool
  );
}

export async function createContentCard(
  ctx: ActiveUserContext,
  levelId: string,
  input: z.infer<typeof CreateContentCardSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const lvlRes = await client.query<{ domain_id: string }>(
        `SELECT domain_id FROM public.levels WHERE id = $1`,
        [levelId]
      );
      if (!lvlRes.rows[0]) throw new AppError("NOT_FOUND", "Level not found.");
      await assertManagesDomain(client, lvlRes.rows[0].domain_id);

      try {
        const res = await client.query(
          `INSERT INTO public.content_cards (level_id, slug, title, summary, body_mdx, card_type, estimated_minutes, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft')
           RETURNING *`,
          [
            levelId,
            input.slug,
            input.title,
            input.summary ?? null,
            input.body_mdx,
            input.card_type,
            input.estimated_minutes,
          ]
        );
        return res.rows[0];
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Content card slug already exists in this level.");
        }
        throw err;
      }
    },
    pool
  );
}

export async function updateContentCard(
  ctx: ActiveUserContext,
  cardId: string,
  input: z.infer<typeof UpdateContentCardSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const cRes = await client.query<{ domain_id: string }>(
        `SELECT l.domain_id FROM public.content_cards cc JOIN public.levels l ON l.id = cc.level_id WHERE cc.id = $1`,
        [cardId]
      );
      if (!cRes.rows[0]) throw new AppError("NOT_FOUND", "Content card not found.");
      await assertManagesDomain(client, cRes.rows[0].domain_id);

      const entries = Object.entries(input).filter(([, v]) => v !== undefined);
      if (entries.length === 0) throw new AppError("VALIDATION_ERROR", "No fields provided.");

      const sets = entries.map(([col], idx) =>
        col === "status" ? `${col} = $${idx + 2}::public.publish_status` : `${col} = $${idx + 2}`
      );
      if (input.status === "published") sets.push(`published_at = COALESCE(published_at, now())`);

      const res = await client.query(
        `UPDATE public.content_cards SET ${sets.join(", ")} WHERE id = $1 RETURNING *`,
        [cardId, ...entries.map(([, v]) => v)]
      );
      return res.rows[0];
    },
    pool
  );
}

export async function createTaskWithVersion(
  ctx: ActiveUserContext,
  levelId: string,
  input: z.infer<typeof CreateTaskSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const lvlRes = await client.query<{ domain_id: string }>(
        `SELECT domain_id FROM public.levels WHERE id = $1`,
        [levelId]
      );
      if (!lvlRes.rows[0]) throw new AppError("NOT_FOUND", "Level not found.");
      await assertManagesDomain(client, lvlRes.rows[0].domain_id);

      try {
        const taskRes = await client.query<{ id: string }>(
          `INSERT INTO public.tasks (
             level_id, slug, title, summary, task_type, evaluation_mode, submission_format,
             xp_reward, first_blood_bonus_xp, is_first_blood_eligible, status
           ) VALUES ($1, $2, $3, $4, $5::public.task_type, $6::public.evaluation_mode, $7::public.submission_format, $8, $9, $10, 'draft')
           RETURNING *`,
          [
            levelId,
            input.slug,
            input.title,
            input.summary ?? null,
            input.task_type,
            input.evaluation_mode,
            input.submission_format,
            input.xp_reward,
            input.first_blood_bonus_xp,
            input.is_first_blood_eligible,
          ]
        );
        const task = taskRes.rows[0]!;

        const verRes = await client.query<{ id: string }>(
          `INSERT INTO public.task_versions (
             task_id, version_number, instructions_md, objectives_md, completion_criteria_md,
             xp_reward, first_blood_bonus_xp, created_by
           ) VALUES ($1, 1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [
            task.id,
            input.instructions_md,
            input.objectives_md ?? null,
            input.completion_criteria_md ?? null,
            input.xp_reward,
            input.first_blood_bonus_xp,
            ctx.userId,
          ]
        );
        const version = verRes.rows[0]!;

        const updatedTaskRes = await client.query(
          `UPDATE public.tasks SET current_version_id = $1 WHERE id = $2 RETURNING *`,
          [version.id, task.id]
        );

        await client.query(
          `SELECT public.record_audit_log($1::public.app_role, 'task.created', 'task', $2, NULL, $3::jsonb, NULL)`,
          [getCurriculumActorRole(ctx), task.id, JSON.stringify({ slug: input.slug })]
        );

        return { task: updatedTaskRes.rows[0], version };
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Task slug already exists in this level.");
        }
        throw err;
      }
    },
    pool
  );
}

export async function updateTaskWithVersioning(
  ctx: ActiveUserContext,
  taskId: string,
  input: z.infer<typeof UpdateTaskSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const tRes = await client.query<{
        id: string;
        status: string;
        current_version_id: string | null;
        xp_reward: number;
        first_blood_bonus_xp: number;
        domain_id: string;
      }>(
        `SELECT t.id, t.status, t.current_version_id, t.xp_reward, t.first_blood_bonus_xp, l.domain_id
         FROM public.tasks t JOIN public.levels l ON l.id = t.level_id WHERE t.id = $1`,
        [taskId]
      );
      const task = tRes.rows[0];
      if (!task) throw new AppError("NOT_FOUND", "Task not found.");
      await assertManagesDomain(client, task.domain_id);

      const curVerRes = task.current_version_id
        ? await client.query<{
            id: string;
            version_number: number;
            instructions_md: string;
            objectives_md: string | null;
            completion_criteria_md: string | null;
          }>(`SELECT * FROM public.task_versions WHERE id = $1`, [task.current_version_id])
        : { rows: [] };
      const curVer = curVerRes.rows[0];

      let newVersionId = task.current_version_id;
      let versionRow = curVer ?? null;

      // Published tasks create a new immutable task_version when substantive content or XP changes
      if (
        task.status === "published" &&
        (input.instructions_md !== undefined || input.xp_reward !== undefined)
      ) {
        const nextVerNum = (curVer?.version_number ?? 0) + 1;
        const insVer = await client.query<{ id: string }>(
          `INSERT INTO public.task_versions (
             task_id, version_number, instructions_md, objectives_md, completion_criteria_md,
             xp_reward, first_blood_bonus_xp, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [
            taskId,
            nextVerNum,
            input.instructions_md ?? curVer?.instructions_md ?? "",
            curVer?.objectives_md ?? null,
            curVer?.completion_criteria_md ?? null,
            input.xp_reward ?? task.xp_reward,
            task.first_blood_bonus_xp,
            ctx.userId,
          ]
        );
        versionRow = (insVer.rows[0] as NonNullable<typeof curVer>) ?? null;
        newVersionId = insVer.rows[0]!.id;
      } else if (input.instructions_md !== undefined && task.current_version_id) {
        const updVer = await client.query(
          `UPDATE public.task_versions SET instructions_md = $1 WHERE id = $2 RETURNING *`,
          [input.instructions_md, task.current_version_id]
        );
        versionRow = updVer.rows[0];
      }

      const updTask = await client.query(
        `UPDATE public.tasks
         SET title = COALESCE($2, title),
             summary = COALESCE($3, summary),
             xp_reward = COALESCE($4, xp_reward),
             deadline_at = CASE WHEN $5::boolean THEN $6::timestamptz ELSE deadline_at END,
             current_version_id = COALESCE($7, current_version_id)
         WHERE id = $1
         RETURNING *`,
        [
          taskId,
          input.title ?? null,
          input.summary ?? null,
          input.xp_reward ?? null,
          input.deadline_at !== undefined,
          input.deadline_at ?? null,
          newVersionId,
        ]
      );

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'task.updated', 'task', $2, NULL, $3::jsonb, NULL)`,
        [
          getCurriculumActorRole(ctx),
          taskId,
          JSON.stringify({ ...input, new_version_id: newVersionId }),
        ]
      );

      return { task: updTask.rows[0], version: versionRow };
    },
    pool
  );
}

export async function publishOrArchiveTask(
  ctx: ActiveUserContext,
  taskId: string,
  status: "published" | "archived",
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const tRes = await client.query<{ domain_id: string; title: string }>(
        `SELECT l.domain_id, t.title FROM public.tasks t JOIN public.levels l ON l.id = t.level_id WHERE t.id = $1`,
        [taskId]
      );
      if (!tRes.rows[0]) throw new AppError("NOT_FOUND", "Task not found.");
      await assertManagesDomain(client, tRes.rows[0].domain_id);

      const updRes = await client.query(
        `UPDATE public.tasks
         SET status = $2::public.publish_status,
             published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END
         WHERE id = $1
         RETURNING *`,
        [taskId, status]
      );

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'task.status_changed', 'task', $2, NULL, $3::jsonb, NULL)`,
        [getCurriculumActorRole(ctx), taskId, JSON.stringify({ status })]
      );

      return updRes.rows[0];
    },
    pool
  );
}

export async function replaceTaskSteps(
  ctx: ActiveUserContext,
  taskId: string,
  steps: z.infer<typeof ReplaceTaskStepsSchema>["steps"],
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const tRes = await client.query<{ current_version_id: string | null; domain_id: string }>(
        `SELECT t.current_version_id, l.domain_id FROM public.tasks t JOIN public.levels l ON l.id = t.level_id WHERE t.id = $1`,
        [taskId]
      );
      const row = tRes.rows[0];
      if (!row || !row.current_version_id)
        throw new AppError("NOT_FOUND", "Task version not found.");
      await assertManagesDomain(client, row.domain_id);

      await client.query(`DELETE FROM public.task_steps WHERE task_version_id = $1`, [
        row.current_version_id,
      ]);

      const inserted = [];
      for (const step of steps) {
        const res = await client.query(
          `INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, instructions_md, is_required)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING *`,
          [
            taskId,
            row.current_version_id,
            step.step_number,
            step.title,
            step.instructions_md ?? null,
            step.is_required,
          ]
        );
        inserted.push(res.rows[0]);
      }

      return inserted;
    },
    pool
  );
}

export async function addTaskResource(
  ctx: ActiveUserContext,
  taskId: string,
  input: z.infer<typeof AddTaskResourceSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const tRes = await client.query<{ domain_id: string }>(
        `SELECT l.domain_id FROM public.tasks t JOIN public.levels l ON l.id = t.level_id WHERE t.id = $1`,
        [taskId]
      );
      if (!tRes.rows[0]) throw new AppError("NOT_FOUND", "Task not found.");
      await assertManagesDomain(client, tRes.rows[0].domain_id);

      const res = await client.query(
        `INSERT INTO public.task_resources (task_id, title, resource_type, url, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [taskId, input.title, input.resource_type, input.url, input.sort_order]
      );
      return res.rows[0];
    },
    pool
  );
}

export interface AdminCurriculumStep {
  id: string;
  step_number: number;
  title: string;
  instructions_md: string | null;
  is_required: boolean;
}

export interface AdminCurriculumResource {
  id: string;
  title: string;
  resource_type: "doc" | "video" | "repo" | "article" | "tool";
  url: string;
  sort_order: number;
}

export interface AdminCurriculumTask {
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
  status: "draft" | "published" | "coming_soon" | "archived";
  current_version_id: string | null;
  version_number: number;
  instructions_md: string;
  steps: AdminCurriculumStep[];
  resources: AdminCurriculumResource[];
}

export interface AdminCurriculumCard {
  id: string;
  level_id: string;
  slug: string;
  title: string;
  summary: string | null;
  body_mdx: string;
  card_type: string;
  estimated_minutes: number;
  status: "draft" | "published" | "coming_soon" | "archived";
}

export interface AdminCurriculumLevel {
  id: string;
  domain_id: string;
  level_number: number;
  slug: string;
  title: string;
  description: string | null;
  unlock_rule: "always_open" | "previous_level_completed" | "min_xp";
  min_domain_xp: number;
  status: "draft" | "published" | "coming_soon" | "archived";
  cards: AdminCurriculumCard[];
  tasks: AdminCurriculumTask[];
}

export interface AdminCurriculumDomain {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  status: "draft" | "published" | "coming_soon" | "archived";
  is_onboarding: boolean;
  sort_order: number;
  manager_ids: string[];
  levels: AdminCurriculumLevel[];
}

export interface AdminAssignableManager {
  id: string;
  email: string;
  full_name: string | null;
}

/**
 * Loads all domains manageable by the caller (including draft/archived levels, cards, and tasks)
 * for the Admin Curriculum Authoring studio.
 */
export async function listAdminCurriculum(
  ctx: ActiveUserContext,
  pool?: Pool
): Promise<{ domains: AdminCurriculumDomain[]; assignableManagers: AdminAssignableManager[] }> {
  requireRole(ctx, ["domain_manager", "training_admin", "super_admin"]);
  const isFullAdmin = ctx.roles.includes("training_admin") || ctx.roles.includes("super_admin");

  return withUserContext(
    ctx.userId,
    async (client) => {
      const domRes = await client.query<{
        id: string;
        slug: string;
        title: string;
        description: string | null;
        cover_image_url: string | null;
        status: AdminCurriculumDomain["status"];
        is_onboarding: boolean;
        sort_order: number;
      }>(
        `SELECT id, slug, title, description, cover_image_url, status, is_onboarding, sort_order
         FROM public.domains
         WHERE app.manages_domain(id)
         ORDER BY sort_order ASC, created_at ASC`
      );

      const domains = domRes.rows;
      const domainIds = domains.map((d) => d.id);

      const assignableManagers = isFullAdmin
        ? (
            await client.query<AdminAssignableManager>(
              `SELECT DISTINCT p.id, p.email, p.full_name
               FROM public.profiles p
               JOIN public.user_roles ur ON ur.user_id = p.id
               WHERE p.status = 'active'
                 AND ur.role IN ('domain_manager', 'training_admin', 'super_admin')
               ORDER BY p.full_name NULLS LAST, p.email ASC`
            )
          ).rows
        : [];

      if (domainIds.length === 0) {
        return { domains: [], assignableManagers };
      }

      const [mgrRes, lvlRes] = await Promise.all([
        client.query<{ domain_id: string; user_id: string }>(
          `SELECT domain_id, user_id
           FROM public.domain_managers
           WHERE domain_id = ANY($1::uuid[])`,
          [domainIds]
        ),
        client.query<Omit<AdminCurriculumLevel, "cards" | "tasks">>(
          `SELECT id, domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status
           FROM public.levels
           WHERE domain_id = ANY($1::uuid[])
           ORDER BY level_number ASC`,
          [domainIds]
        ),
      ]);

      const levelIds = lvlRes.rows.map((l) => l.id);
      const [cardsRes, tasksRes] =
        levelIds.length === 0
          ? [{ rows: [] as AdminCurriculumCard[] }, { rows: [] }]
          : await Promise.all([
              client.query<AdminCurriculumCard>(
                `SELECT id, level_id, slug, title, summary, body_mdx, card_type, estimated_minutes, status
                 FROM public.content_cards
                 WHERE level_id = ANY($1::uuid[])
                 ORDER BY sort_order ASC, created_at ASC`,
                [levelIds]
              ),
              client.query<
                Omit<AdminCurriculumTask, "steps" | "resources"> & {
                  version_number: number | null;
                  instructions_md: string | null;
                }
              >(
                `SELECT t.id, t.level_id, t.slug, t.title, t.summary, t.task_type, t.evaluation_mode,
                        t.submission_format, t.xp_reward, t.first_blood_bonus_xp, t.is_first_blood_eligible,
                        t.status, t.current_version_id,
                        COALESCE(tv.version_number, 1) AS version_number,
                        COALESCE(tv.instructions_md, '') AS instructions_md
                 FROM public.tasks t
                 LEFT JOIN public.task_versions tv ON tv.id = t.current_version_id
                 WHERE t.level_id = ANY($1::uuid[])
                 ORDER BY t.sort_order ASC, t.created_at ASC`,
                [levelIds]
              ),
            ]);

      const versionIds = tasksRes.rows
        .map((t) => t.current_version_id)
        .filter((id): id is string => Boolean(id));
      const taskIds = tasksRes.rows.map((t) => t.id);

      const [stepsRes, resourcesRes] = await Promise.all([
        versionIds.length === 0
          ? { rows: [] as Array<AdminCurriculumStep & { task_version_id: string }> }
          : client.query<AdminCurriculumStep & { task_version_id: string }>(
              `SELECT id, task_version_id, step_number, title, instructions_md, is_required
               FROM public.task_steps
               WHERE task_version_id = ANY($1::uuid[])
               ORDER BY step_number ASC`,
              [versionIds]
            ),
        taskIds.length === 0
          ? { rows: [] as Array<AdminCurriculumResource & { task_id: string }> }
          : client.query<AdminCurriculumResource & { task_id: string }>(
              `SELECT id, task_id, title, resource_type, url, sort_order
               FROM public.task_resources
               WHERE task_id = ANY($1::uuid[])
               ORDER BY sort_order ASC, created_at ASC`,
              [taskIds]
            ),
      ]);

      const stepsByVersion = new Map<string, AdminCurriculumStep[]>();
      for (const s of stepsRes.rows) {
        const list = stepsByVersion.get(s.task_version_id) ?? [];
        list.push({
          id: s.id,
          step_number: s.step_number,
          title: s.title,
          instructions_md: s.instructions_md,
          is_required: s.is_required,
        });
        stepsByVersion.set(s.task_version_id, list);
      }

      const resourcesByTask = new Map<string, AdminCurriculumResource[]>();
      for (const r of resourcesRes.rows) {
        const list = resourcesByTask.get(r.task_id) ?? [];
        list.push({
          id: r.id,
          title: r.title,
          resource_type: r.resource_type,
          url: r.url,
          sort_order: r.sort_order,
        });
        resourcesByTask.set(r.task_id, list);
      }

      const cardsByLevel = new Map<string, AdminCurriculumCard[]>();
      for (const c of cardsRes.rows) {
        const list = cardsByLevel.get(c.level_id) ?? [];
        list.push(c);
        cardsByLevel.set(c.level_id, list);
      }

      const tasksByLevel = new Map<string, AdminCurriculumTask[]>();
      for (const t of tasksRes.rows) {
        const list = tasksByLevel.get(t.level_id) ?? [];
        list.push({
          ...t,
          version_number: Number(t.version_number ?? 1),
          instructions_md: t.instructions_md ?? "",
          steps: t.current_version_id ? (stepsByVersion.get(t.current_version_id) ?? []) : [],
          resources: resourcesByTask.get(t.id) ?? [],
        });
        tasksByLevel.set(t.level_id, list);
      }

      const levelsByDomain = new Map<string, AdminCurriculumLevel[]>();
      for (const l of lvlRes.rows) {
        const list = levelsByDomain.get(l.domain_id) ?? [];
        list.push({
          ...l,
          cards: cardsByLevel.get(l.id) ?? [],
          tasks: tasksByLevel.get(l.id) ?? [],
        });
        levelsByDomain.set(l.domain_id, list);
      }

      const managersByDomain = new Map<string, string[]>();
      for (const m of mgrRes.rows) {
        const list = managersByDomain.get(m.domain_id) ?? [];
        list.push(m.user_id);
        managersByDomain.set(m.domain_id, list);
      }

      return {
        domains: domains.map((d) => ({
          ...d,
          manager_ids: managersByDomain.get(d.id) ?? [],
          levels: levelsByDomain.get(d.id) ?? [],
        })),
        assignableManagers,
      };
    },
    pool
  );
}
