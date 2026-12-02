import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listAuditLogs } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  actor_id: z.string().optional(),
  entity_type: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `admin:audit:${getClientIp(request)}`,
      maxRequests: 60,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const q = QuerySchema.parse({
      actor_id: url.searchParams.get("actor_id") || undefined,
      entity_type: url.searchParams.get("entity_type") || undefined,
      cursor: url.searchParams.get("cursor") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });
    if (q.actor_id) assertUuid(q.actor_id, "actor_id");

    const res = await listAuditLogs(user, {
      actorId: q.actor_id,
      entityType: q.entity_type,
      cursor: q.cursor,
      limit: q.limit,
    });
    return {
      userId: user.userId,
      response: jsonSuccess(res, { request_id: requestId }),
    };
  });
}
