import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { requireRole, type ActiveUserContext, type AppRole } from "@/modules/iam";

export const SetUserRolesSchema = z.strictObject({
  roles: z
    .array(
      z.enum([
        "student",
        "evaluator",
        "domain_manager",
        "event_manager",
        "training_admin",
        "super_admin",
      ])
    )
    .min(1),
});

export async function setUserRoles(
  ctx: ActiveUserContext,
  targetUserId: string,
  roles: AppRole[],
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  const isSuperAdmin = ctx.roles.includes("super_admin");
  const uniqueRoles = Array.from(new Set(roles));

  if (!isSuperAdmin && uniqueRoles.includes("super_admin")) {
    throw new AppError("FORBIDDEN", "Only super_admin may grant super_admin role.");
  }

  return withUserContext(
    ctx.userId,
    async (client) => {
      const targetRes = await client.query(`SELECT id FROM public.profiles WHERE id = $1`, [
        targetUserId,
      ]);
      if (!targetRes.rows[0]) throw new AppError("NOT_FOUND", "Target user not found.");

      const beforeRes = await client.query<{ role: AppRole }>(
        `SELECT role FROM public.user_roles WHERE user_id = $1`,
        [targetUserId]
      );
      const beforeRoles = beforeRes.rows.map((r) => r.role);

      if (!isSuperAdmin && beforeRoles.includes("super_admin")) {
        throw new AppError("FORBIDDEN", "training_admin cannot modify roles of a super_admin.");
      }

      const toDelete = beforeRoles.filter((r) => !uniqueRoles.includes(r));
      const toAdd = uniqueRoles.filter((r) => !beforeRoles.includes(r));

      if (toDelete.length > 0) {
        await client.query(
          `DELETE FROM public.user_roles WHERE user_id = $1 AND role = ANY($2::public.app_role[])`,
          [targetUserId, toDelete]
        );
      }

      for (const role of toAdd) {
        await client.query(
          `INSERT INTO public.user_roles (user_id, role, granted_by)
           VALUES ($1, $2::public.app_role, $3) ON CONFLICT DO NOTHING`,
          [targetUserId, role, ctx.userId]
        );
      }

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'user.roles_updated', 'profile', $2, $3::jsonb, $4::jsonb, NULL)`,
        [
          isSuperAdmin ? "super_admin" : "training_admin",
          targetUserId,
          JSON.stringify({ roles: beforeRoles }),
          JSON.stringify({ roles: uniqueRoles }),
        ]
      );

      return { roles: uniqueRoles };
    },
    pool
  );
}

export async function listAuditLogs(
  ctx: ActiveUserContext,
  options?: { actorId?: string; entityType?: string; cursor?: string; limit?: number },
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));

  return withUserContext(
    ctx.userId,
    async (client) => {
      const params: unknown[] = [];
      const filters: string[] = [];

      if (options?.actorId) {
        params.push(options.actorId);
        filters.push(`actor_id = $${params.length}`);
      }
      if (options?.entityType) {
        params.push(options.entityType);
        filters.push(`entity_type = $${params.length}`);
      }
      if (options?.cursor) {
        params.push(options.cursor);
        filters.push(`created_at < $${params.length}::timestamptz`);
      }

      const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
      params.push(limit + 1);
      const res = await client.query<{ created_at: string } & Record<string, unknown>>(
        `SELECT * FROM public.admin_audit_logs
         ${whereClause}
         ORDER BY created_at DESC
         LIMIT $${params.length}`,
        params
      );

      const hasMore = res.rows.length > limit;
      const items = hasMore ? res.rows.slice(0, limit) : res.rows;
      return {
        items,
        next_cursor: hasMore ? (items[items.length - 1]?.created_at ?? null) : null,
      };
    },
    pool
  );
}

export async function getAdminAnalyticsOverview(
  ctx: ActiveUserContext,
  windowDays = 7,
  pool?: Pool
) {
  requireRole(ctx, ["training_admin", "super_admin"]);
  return withUserContext(
    ctx.userId,
    async (client) => {
      const studentsRes = await client.query<{ total: string; active: string }>(
        `SELECT count(*)::text AS total,
                count(*) FILTER (WHERE status = 'active')::text AS active
         FROM public.profiles`
      );
      const activeRes = await client.query<{ active_learners: string }>(
        `SELECT count(DISTINCT user_id)::text AS active_learners
         FROM public.user_task_progress
         WHERE last_activity_at >= now() - ($1 || ' days')::interval`,
        [windowDays]
      );
      const pendingRes = await client.query<{ pending_count: string }>(
        `SELECT count(*)::text AS pending_count
         FROM public.submissions
         WHERE status IN ('pending', 'under_review')`
      );
      const xpRes = await client.query<{ total_xp: string; approvals: string }>(
        `SELECT COALESCE(SUM(xp_delta), 0)::text AS total_xp,
                count(*) FILTER (WHERE event_type = 'task_completion')::text AS approvals
         FROM public.xp_ledger
         WHERE created_at >= now() - ($1 || ' days')::interval`,
        [windowDays]
      );
      const compRes = await client.query<{ active_competitions: string }>(
        `SELECT count(*)::text AS active_competitions
         FROM public.competitions WHERE status = 'active'`
      );
      const domainActRes = await client.query(
        `SELECT d.id AS domain_id, d.slug, d.title,
                COALESCE(SUM(uds.tasks_completed), 0)::int AS tasks_completed,
                COALESCE(SUM(uds.domain_xp), 0)::int AS total_xp
         FROM public.domains d
         LEFT JOIN public.user_domain_stats uds ON uds.domain_id = d.id
         WHERE d.is_onboarding = false
         GROUP BY d.id, d.slug, d.title, d.sort_order
         ORDER BY d.sort_order ASC`
      );

      return {
        kpis: {
          total_students: Number(studentsRes.rows[0]?.total ?? 0),
          active_students: Number(studentsRes.rows[0]?.active ?? 0),
          window_active_learners: Number(activeRes.rows[0]?.active_learners ?? 0),
          pending_submissions: Number(pendingRes.rows[0]?.pending_count ?? 0),
          window_xp_awarded: Number(xpRes.rows[0]?.total_xp ?? 0),
          window_approvals: Number(xpRes.rows[0]?.approvals ?? 0),
          active_competitions: Number(compRes.rows[0]?.active_competitions ?? 0),
        },
        domain_activity: domainActRes.rows,
        xp_distribution: [],
      };
    },
    pool
  );
}
