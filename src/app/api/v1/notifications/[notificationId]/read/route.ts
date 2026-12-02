import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  assertUuid,
  getClientIp,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { markNotificationRead } from "@/modules/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ notificationId: string }> }
) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `notif:read:${getClientIp(request)}`,
      maxRequests: 60,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { notificationId } = await context.params;
    assertUuid(notificationId, "notificationId");

    const res = await markNotificationRead(user.userId, notificationId);
    return {
      userId: user.userId,
      response: jsonSuccess(res, { request_id: requestId }),
    };
  });
}
