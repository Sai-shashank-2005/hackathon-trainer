import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getGlobalOrWeeklyLeaderboard } from "@/modules/gamification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  cohort_id: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `lb:weekly:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);

    const url = new URL(request.url);
    const q = QuerySchema.parse({
      cohort_id: url.searchParams.get("cohort_id") || undefined,
      page: url.searchParams.get("page") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });
    if (q.cohort_id) assertUuid(q.cohort_id, "cohort_id");

    const data = await getGlobalOrWeeklyLeaderboard(user.userId, "weekly", {
      cohortId: q.cohort_id,
      page: q.page,
      limit: q.limit,
    });
    return {
      userId: user.userId,
      response: jsonSuccess(
        { entries: data.entries, my_rank: data.my_rank, resets_at: data.resets_at },
        { request_id: requestId, pagination: data.pagination }
      ),
    };
  });
}
