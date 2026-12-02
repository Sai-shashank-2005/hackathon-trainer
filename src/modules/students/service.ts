import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { requireRole, type ActiveUserContext } from "@/modules/iam";

export const CreateStudentSchema = z.strictObject({
  email: z.string().trim().email(),
  full_name: z.string().trim().min(1).max(100),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{3,32}$/)
    .optional(),
  cohort_id: z.string().uuid().optional(),
});

export const ImportStudentsCsvSchema = z.strictObject({
  csv_content: z.string().min(1).max(200_000),
  default_cohort_id: z.string().uuid().optional(),
});

export const UpdateStudentStatusSchema = z.strictObject({
  status: z.enum(["invited", "active", "suspended", "deactivated"]),
  reason: z.string().trim().min(3).max(500),
});

export const CreateCohortSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(500).optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
});

export const UpdateCohortMembersSchema = z.strictObject({
  add_user_ids: z.array(z.string().uuid()).default([]),
  remove_user_ids: z.array(z.string().uuid()).default([]),
});

function getAdminActorRole(ctx: ActiveUserContext) {
  return ctx.roles.includes("super_admin") ? "super_admin" : "training_admin";
}

export async function listAdminStudents(
  ctx: ActiveUserContext,
  options?: { status?: string; cohortId?: string; q?: string; page?: number; limit?: number },
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  const offset = (page - 1) * limit;

  return withUserContext(
    ctx.userId,
    async (client) => {
      const params: unknown[] = [];
      const filters: string[] = [];

      if (options?.status) {
        params.push(options.status);
        filters.push(`p.status = $${params.length}::public.account_status`);
      }
      if (options?.cohortId) {
        params.push(options.cohortId);
        filters.push(
          `EXISTS (SELECT 1 FROM public.cohort_members cm WHERE cm.user_id = p.id AND cm.cohort_id = $${params.length})`
        );
      }
      if (options?.q) {
        params.push(`%${options.q.trim()}%`);
        filters.push(
          `(p.email ILIKE $${params.length} OR COALESCE(p.full_name, '') ILIKE $${params.length} OR COALESCE(p.username, '') ILIKE $${params.length})`
        );
      }

      const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total FROM public.profiles p ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      params.push(limit, offset);
      const rowsRes = await client.query(
        `SELECT p.id, p.email, p.username, p.full_name, p.github_handle, p.status,
                p.onboarding_completed_at, p.created_at,
                COALESCE(us.total_xp, 0) AS total_xp,
                COALESCE(us.tasks_completed, 0) AS tasks_completed,
                (
                  SELECT COALESCE(array_agg(ur.role::text), '{}'::text[])
                  FROM public.user_roles ur WHERE ur.user_id = p.id
                ) AS roles
         FROM public.profiles p
         LEFT JOIN public.user_stats us ON us.user_id = p.id
         ${whereClause}
         ORDER BY p.created_at DESC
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

export async function provisionSingleStudent(
  ctx: ActiveUserContext,
  input: z.infer<typeof CreateStudentSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      try {
        const res = await client.query<{ id: string }>(
          `SELECT public.admin_provision_student($1, $2, $3, $4) AS id`,
          [input.email, input.full_name, input.username ?? null, input.cohort_id ?? null]
        );
        const studentId = res.rows[0]!.id;

        await client.query(
          `SELECT public.record_audit_log($1::public.app_role, 'student.created', 'profile', $2, NULL, $3::jsonb, NULL)`,
          [
            getAdminActorRole(ctx),
            studentId,
            JSON.stringify({
              email: input.email.toLowerCase(),
              cohort_id: input.cohort_id ?? null,
            }),
          ]
        );

        const profileRes = await client.query(
          `SELECT id, email, username, full_name, status, created_at FROM public.profiles WHERE id = $1`,
          [studentId]
        );
        return profileRes.rows[0];
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("EMAIL_EXISTS")) {
          throw new AppError("CONFLICT", "A user with this email already exists.");
        }
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Username or email already exists.");
        }
        throw err;
      }
    },
    pool
  );
}

function parseCsvLines(csvContent: string): string[][] {
  return csvContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, "")));
}

export async function importStudentsCsv(
  ctx: ActiveUserContext,
  input: z.infer<typeof ImportStudentsCsvSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  const rows = parseCsvLines(input.csv_content);
  if (rows.length < 2) {
    throw new AppError(
      "VALIDATION_ERROR",
      "CSV must contain a header row and at least one student row."
    );
  }

  const header = rows[0]!.map((h) => h.toLowerCase());
  const emailIdx = header.indexOf("email");
  const nameIdx = header.indexOf("full_name");
  const usernameIdx = header.indexOf("username");
  const cohortSlugIdx = header.indexOf("cohort_slug");

  if (emailIdx === -1 || nameIdx === -1) {
    throw new AppError("VALIDATION_ERROR", "CSV header must include email and full_name columns.");
  }

  const dataRows = rows.slice(1);
  if (dataRows.length > 500) {
    throw new AppError("VALIDATION_ERROR", "CSV import is limited to 500 rows per request.");
  }

  return withUserContext(
    ctx.userId,
    async (client) => {
      const cohortsRes = await client.query<{ id: string; slug: string }>(
        `SELECT id, slug FROM public.cohorts`
      );
      const cohortBySlug = new Map(cohortsRes.rows.map((c) => [c.slug, c.id]));

      let created = 0;
      let skipped = 0;
      const errors: Array<{ row: number; email?: string; reason: string }> = [];

      for (let i = 0; i < dataRows.length; i++) {
        const cols = dataRows[i]!;
        const rowNum = i + 2;
        const email = cols[emailIdx] ?? "";
        const fullName = cols[nameIdx] ?? "";
        const username = usernameIdx >= 0 ? cols[usernameIdx] || undefined : undefined;
        const cohortSlug = cohortSlugIdx >= 0 ? cols[cohortSlugIdx] || undefined : undefined;

        const parsedRow = CreateStudentSchema.safeParse({
          email,
          full_name: fullName,
          username,
          cohort_id: cohortSlug ? cohortBySlug.get(cohortSlug) : input.default_cohort_id,
        });

        if (!parsedRow.success) {
          errors.push({
            row: rowNum,
            email,
            reason: parsedRow.error.issues.map((iss) => iss.message).join("; "),
          });
          continue;
        }

        if (cohortSlug && !cohortBySlug.has(cohortSlug)) {
          errors.push({ row: rowNum, email, reason: `Unknown cohort slug "${cohortSlug}"` });
          continue;
        }

        await client.query(`SAVEPOINT csv_row`);
        try {
          await client.query(`SELECT public.admin_provision_student($1, $2, $3, $4)`, [
            parsedRow.data.email,
            parsedRow.data.full_name,
            parsedRow.data.username ?? null,
            parsedRow.data.cohort_id ?? null,
          ]);
          await client.query(`RELEASE SAVEPOINT csv_row`);
          created++;
        } catch (err: unknown) {
          await client.query(`ROLLBACK TO SAVEPOINT csv_row`);
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("EMAIL_EXISTS")) {
            skipped++;
          } else {
            errors.push({ row: rowNum, email, reason: msg || "Insert failed" });
          }
        }
      }

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'student.csv_imported', 'profile', NULL, NULL, $2::jsonb, NULL)`,
        [
          getAdminActorRole(ctx),
          JSON.stringify({
            total_rows: dataRows.length,
            created,
            skipped,
            error_count: errors.length,
          }),
        ]
      );

      return { created, skipped, errors };
    },
    pool
  );
}

export async function updateStudentStatus(
  ctx: ActiveUserContext,
  studentId: string,
  input: z.infer<typeof UpdateStudentStatusSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      try {
        const res = await client.query(
          `SELECT * FROM public.admin_update_student_status($1, $2::public.account_status, $3)`,
          [studentId, input.status, input.reason]
        );
        return res.rows[0];
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("FORBIDDEN")) throw new AppError("FORBIDDEN", msg);
        if (msg.includes("NOT_FOUND")) throw new AppError("NOT_FOUND", msg);
        throw err;
      }
    },
    pool
  );
}

export async function listCohorts(
  ctx: ActiveUserContext,
  options?: { page?: number; limit?: number; isActive?: boolean },
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin", "event_manager"]);
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  const offset = (page - 1) * limit;

  return withUserContext(
    ctx.userId,
    async (client) => {
      const params: unknown[] = [];
      const whereClause =
        options?.isActive !== undefined
          ? (params.push(options.isActive), `WHERE c.is_active = $1`)
          : "";

      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total FROM public.cohorts c ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      params.push(limit, offset);
      const res = await client.query(
        `SELECT c.*, (SELECT count(*)::int FROM public.cohort_members cm WHERE cm.cohort_id = c.id) AS member_count
         FROM public.cohorts c
         ${whereClause}
         ORDER BY c.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      return {
        items: res.rows,
        pagination: { page, limit, total, has_more: offset + res.rows.length < total },
      };
    },
    pool
  );
}

export async function createCohort(
  ctx: ActiveUserContext,
  input: z.infer<typeof CreateCohortSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      try {
        const res = await client.query(
          `INSERT INTO public.cohorts (name, slug, description, start_date, end_date, created_by)
           VALUES ($1, $2, $3, $4::date, $5::date, $6)
           RETURNING *`,
          [
            input.name,
            input.slug,
            input.description ?? null,
            input.start_date ?? null,
            input.end_date ?? null,
            ctx.userId,
          ]
        );
        const cohort = res.rows[0]!;
        await client.query(
          `SELECT public.record_audit_log($1::public.app_role, 'cohort.created', 'cohort', $2, NULL, $3::jsonb, NULL)`,
          [getAdminActorRole(ctx), cohort.id, JSON.stringify({ slug: input.slug })]
        );
        return cohort;
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Cohort slug already exists.");
        }
        throw err;
      }
    },
    pool
  );
}

export async function updateCohortMembers(
  ctx: ActiveUserContext,
  cohortId: string,
  input: z.infer<typeof UpdateCohortMembersSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const cRes = await client.query(`SELECT id FROM public.cohorts WHERE id = $1`, [cohortId]);
      if (!cRes.rows[0]) {
        throw new AppError("NOT_FOUND", "Cohort not found.");
      }

      let added = 0;
      let removed = 0;

      if (input.add_user_ids.length > 0) {
        const addRes = await client.query(
          `INSERT INTO public.cohort_members (cohort_id, user_id)
           SELECT $1, unnest($2::uuid[])
           ON CONFLICT DO NOTHING`,
          [cohortId, input.add_user_ids]
        );
        added = addRes.rowCount ?? 0;
      }

      if (input.remove_user_ids.length > 0) {
        const remRes = await client.query(
          `DELETE FROM public.cohort_members
           WHERE cohort_id = $1 AND user_id = ANY($2::uuid[])`,
          [cohortId, input.remove_user_ids]
        );
        removed = remRes.rowCount ?? 0;
      }

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'cohort.members_updated', 'cohort', $2, NULL, $3::jsonb, NULL)`,
        [getAdminActorRole(ctx), cohortId, JSON.stringify({ added, removed })]
      );

      return { added, removed };
    },
    pool
  );
}
