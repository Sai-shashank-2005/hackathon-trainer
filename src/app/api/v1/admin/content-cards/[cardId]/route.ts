import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  assertUuid,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { UpdateContentCardSchema, updateContentCard } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ cardId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:cards:update:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { cardId } = await context.params;
    assertUuid(cardId, "cardId");
    const input = UpdateContentCardSchema.parse(await parseJsonBody(request));
    const contentCard = await updateContentCard(user, cardId, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ content_card: contentCard }, { request_id: requestId }),
    };
  });
}
