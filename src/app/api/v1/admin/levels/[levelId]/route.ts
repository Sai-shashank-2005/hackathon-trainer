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
import { UpdateLevelSchema, updateLevel } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ levelId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:levels:update:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { levelId } = await context.params;
    assertUuid(levelId, "levelId");
    const input = UpdateLevelSchema.parse(await parseJsonBody(request));
    const level = await updateLevel(user, levelId, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ level }, { request_id: requestId }),
    };
  });
}
