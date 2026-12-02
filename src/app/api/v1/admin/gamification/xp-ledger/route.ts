import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { auditAllXpLedger } from "@/modules/gamification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  user_id: z.string().optional(),
  event_type: z
    .enum([
      "task_completion",
      "first_blood_bonus",
      "competition_reward",
      "achievement_bonus",
      "admin_adjustment",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `admin:xp:ledger:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const q = QuerySchema.parse({
      user_id: url.searchParams.get("user_id") || undefined,
      event_type: url.searchParams.get("event_type") || undefined,
      page: url.searchParams.get("page") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });
    if (q.user_id) assertUuid(q.user_id, "user_id");

    const res = await auditAllXpLedger(user, {
      userId: q.user_id,
      eventType: q.event_type,
      page: q.page,
      limit: q.limit,
    });
    return {
      userId: user.userId,
      response: jsonSuccess(
        { items: res.items },
        { request_id: requestId, pagination: res.pagination }
      ),
    };
  });
}
