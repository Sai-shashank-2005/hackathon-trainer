import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getDomainLeaderboard } from "@/modules/gamification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request, context: { params: Promise<{ domainId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `lb:domain:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { domainId } = await context.params;
    assertUuid(domainId, "domainId");

    const url = new URL(request.url);
    const q = QuerySchema.parse({
      page: url.searchParams.get("page") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });

    const data = await getDomainLeaderboard(user.userId, domainId, q);
    return {
      userId: user.userId,
      response: jsonSuccess(
        { entries: data.entries, my_rank: data.my_rank },
        { request_id: requestId, pagination: data.pagination }
      ),
    };
  });
}
