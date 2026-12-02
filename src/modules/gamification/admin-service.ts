import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { requireRole, type ActiveUserContext } from "@/modules/iam";

export const XpAdjustmentSchema = z.strictObject({
  user_id: z.string().uuid(),
  domain_id: z.string().uuid().optional(),
  xp_delta: z
    .number()
    .int()
    .refine((n) => n !== 0, "xp_delta must be non-zero"),
  reason: z.string().trim().min(5).max(500),
});

export const CreateAchievementSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(400),
  category: z.string().trim().min(2).max(60),
  rule_type: z.string().trim().min(2).max(60),
  rule_config: z.record(z.string(), z.unknown()),
  xp_bonus: z.number().int().min(0),
});

export async function issueManualXpAdjustment(
  ctx: ActiveUserContext,
  idempotencyKey: string,
  input: z.infer<typeof XpAdjustmentSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new AppError("VALIDATION_ERROR", "Idempotency-Key header is required (8–128 chars).");
  }

  return withUserContext(
    ctx.userId,
    async (client) => {
      const adjRes = await client.query<{
        adjust_user_xp: { ledger_id: string; replayed: boolean };
      }>(`SELECT public.adjust_user_xp($1, $2, $3, $4, $5) AS adjust_user_xp`, [
        input.user_id,
        input.domain_id ?? null,
        input.xp_delta,
        input.reason,
        idempotencyKey,
      ]);
      const result = adjRes.rows[0]!.adjust_user_xp;

      if (!result.replayed) {
        const actorRole = ctx.roles.includes("super_admin") ? "super_admin" : "training_admin";
        await client.query(
          `SELECT public.record_audit_log($1::public.app_role, 'xp.adjusted', 'xp_ledger', $2, NULL, $3::jsonb, NULL)`,
          [actorRole, result.ledger_id, JSON.stringify(input)]
        );
      }

      const ledgerRes = await client.query(`SELECT * FROM public.xp_ledger WHERE id = $1`, [
        result.ledger_id,
      ]);
      const statsRes = await client.query(`SELECT * FROM public.user_stats WHERE user_id = $1`, [
        input.user_id,
      ]);

      return {
        ledger_entry: ledgerRes.rows[0],
        user_stats: statsRes.rows[0],
        replayed: result.replayed,
      };
    },
    pool
  );
}

export async function auditAllXpLedger(
  ctx: ActiveUserContext,
  options?: { userId?: string; eventType?: string; page?: number; limit?: number },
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
      if (options?.userId) {
        params.push(options.userId);
        filters.push(`xl.user_id = $${params.length}`);
      }
      if (options?.eventType) {
        params.push(options.eventType);
        filters.push(`xl.event_type = $${params.length}::public.xp_event_type`);
      }

      const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total FROM public.xp_ledger xl ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      params.push(limit, offset);
      const rowsRes = await client.query(
        `SELECT xl.*, pp.full_name AS student_name, pp.username AS student_username
         FROM public.xp_ledger xl
         LEFT JOIN public.public_profiles pp ON pp.id = xl.user_id
         ${whereClause}
         ORDER BY xl.created_at DESC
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

export async function createAchievement(
  ctx: ActiveUserContext,
  input: z.infer<typeof CreateAchievementSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      try {
        const res = await client.query(
          `INSERT INTO public.achievements (slug, title, description, category, rule_type, rule_config, xp_bonus)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
           RETURNING *`,
          [
            input.slug,
            input.title,
            input.description,
            input.category,
            input.rule_type,
            JSON.stringify(input.rule_config),
            input.xp_bonus,
          ]
        );
        return res.rows[0];
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Achievement slug already exists.");
        }
        throw err;
      }
    },
    pool
  );
}
