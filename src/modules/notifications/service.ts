import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { requireRole, type ActiveUserContext } from "@/modules/iam";

export const PublishAnnouncementSchema = z.strictObject({
  title: z.string().trim().min(2).max(160),
  body_md: z.string().trim().min(2).max(5000),
  target_type: z.enum(["all", "cohort", "user"]),
  target_cohort_id: z.string().uuid().optional(),
  target_user_id: z.string().uuid().optional(),
  priority: z.enum(["normal", "important", "urgent"]).default("normal"),
});

export async function listMyNotifications(
  userId: string,
  options?: { unreadOnly?: boolean; cursor?: string; limit?: number },
  pool?: Pool
) {
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  return withUserContext(
    userId,
    async (client) => {
      const params: unknown[] = [userId];
      const filters = [`user_id = $1`];

      if (options?.unreadOnly) {
        filters.push(`is_read = false`);
      }
      if (options?.cursor) {
        params.push(options.cursor);
        filters.push(`created_at < $${params.length}::timestamptz`);
      }

      params.push(limit + 1);
      const listRes = await client.query<{ created_at: string } & Record<string, unknown>>(
        `SELECT * FROM public.notifications
         WHERE ${filters.join(" AND ")}
         ORDER BY created_at DESC
         LIMIT $${params.length}`,
        params
      );
      const unreadRes = await client.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM public.notifications WHERE user_id = $1 AND is_read = false`,
        [userId]
      );

      const hasMore = listRes.rows.length > limit;
      const items = hasMore ? listRes.rows.slice(0, limit) : listRes.rows;

      return {
        items,
        unread_count: Number(unreadRes.rows[0]?.count ?? 0),
        next_cursor: hasMore ? (items[items.length - 1]?.created_at ?? null) : null,
      };
    },
    pool
  );
}

export async function markNotificationRead(userId: string, notificationId: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const res = await client.query<{ read_at: string }>(
        `UPDATE public.notifications
         SET is_read = true, read_at = COALESCE(read_at, now())
         WHERE id = $1 AND user_id = $2
         RETURNING read_at`,
        [notificationId, userId]
      );
      if (!res.rows[0]) throw new AppError("NOT_FOUND", "Notification not found.");
      return { read_at: res.rows[0].read_at };
    },
    pool
  );
}

export async function markAllNotificationsRead(userId: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const res = await client.query(
        `UPDATE public.notifications
         SET is_read = true, read_at = now()
         WHERE user_id = $1 AND is_read = false`,
        [userId]
      );
      return { updated_count: res.rowCount ?? 0 };
    },
    pool
  );
}

export async function publishAnnouncement(
  ctx: ActiveUserContext,
  input: z.infer<typeof PublishAnnouncementSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["event_manager", "training_admin", "super_admin"]);
  if (input.target_type === "cohort" && !input.target_cohort_id) {
    throw new AppError("VALIDATION_ERROR", "target_cohort_id is required for cohort target.");
  }
  if (input.target_type === "user" && !input.target_user_id) {
    throw new AppError("VALIDATION_ERROR", "target_user_id is required for user target.");
  }

  return withUserContext(
    ctx.userId,
    async (client) => {
      const res = await client.query<{
        publish_announcement: { announcement_id: string; recipient_count: number };
      }>(`SELECT public.publish_announcement($1, $2, $3, $4, $5, $6) AS publish_announcement`, [
        input.title,
        input.body_md,
        input.target_type,
        input.target_cohort_id ?? null,
        input.target_user_id ?? null,
        input.priority,
      ]);
      const out = res.rows[0]!.publish_announcement;
      const annRes = await client.query(`SELECT * FROM public.announcements WHERE id = $1`, [
        out.announcement_id,
      ]);

      return {
        announcement: annRes.rows[0],
        recipient_count: out.recipient_count,
      };
    },
    pool
  );
}
