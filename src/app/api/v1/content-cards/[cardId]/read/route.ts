import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  assertUuid,
  getClientIp,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { markContentCardRead } from "@/modules/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ cardId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `cards:read:${getClientIp(request)}`,
      maxRequests: 60,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { cardId } = await context.params;
    assertUuid(cardId, "cardId");

    const data = await markContentCardRead(user.userId, cardId);
    return {
      userId: user.userId,
      response: jsonSuccess(data, { request_id: requestId }),
    };
  });
}
