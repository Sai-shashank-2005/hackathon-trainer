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
import { SetUserRolesSchema, setUserRoles } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request, context: { params: Promise<{ userId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:users:roles:${getClientIp(request)}`,
      maxRequests: 20,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { userId: targetUserId } = await context.params;
    assertUuid(targetUserId, "userId");
    const input = SetUserRolesSchema.parse(await parseJsonBody(request));
    const res = await setUserRoles(user, targetUserId, input.roles);
    return {
      userId: user.userId,
      response: jsonSuccess(res, { request_id: requestId }),
    };
  });
}
