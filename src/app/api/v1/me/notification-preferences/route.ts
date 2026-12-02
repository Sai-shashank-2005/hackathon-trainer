import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import {
  UpdateNotificationPreferencesSchema,
  updateMyNotificationPreferences,
} from "@/modules/iam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);

    const ip = getClientIp(request);
    await checkSharedRateLimit({
      key: `me:prefs:patch:${ip}`,
      maxRequests: 30,
      windowMs: 60_000,
    });

    const user = await requireAuthenticatedUser(request.headers);
    const rawBody = await parseJsonBody(request);
    const input = UpdateNotificationPreferencesSchema.parse(rawBody);
    const preferences = await updateMyNotificationPreferences(user.userId, input);

    return {
      userId: user.userId,
      response: jsonSuccess({ preferences }, { request_id: requestId }),
    };
  });
}
