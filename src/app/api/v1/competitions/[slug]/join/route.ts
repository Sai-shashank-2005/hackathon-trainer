import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  assertUuid,
  getClientIp,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { joinCompetition } from "@/modules/competitions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `comp:join:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { slug: competitionId } = await context.params;
    assertUuid(competitionId, "competitionId");

    const participant = await joinCompetition(user.userId, competitionId);
    return {
      userId: user.userId,
      response: jsonSuccess({ participant }, { request_id: requestId }),
    };
  });
}
