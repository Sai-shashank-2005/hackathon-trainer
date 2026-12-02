import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { markAllNotificationsRead } from "@/modules/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `notif:readall:${getClientIp(request)}`,
      maxRequests: 20,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const res = await markAllNotificationsRead(user.userId);
    return {
      userId: user.userId,
      response: jsonSuccess(res, { request_id: requestId }),
    };
  });
}
