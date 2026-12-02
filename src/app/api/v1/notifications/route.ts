import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listMyNotifications } from "@/modules/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  unread_only: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `notif:list:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const q = QuerySchema.parse({
      unread_only: url.searchParams.get("unread_only") || undefined,
      cursor: url.searchParams.get("cursor") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });
    const res = await listMyNotifications(user.userId, {
      unreadOnly: q.unread_only,
      cursor: q.cursor,
      limit: q.limit,
    });
    return {
      userId: user.userId,
      response: jsonSuccess(res, { request_id: requestId }),
    };
  });
}
