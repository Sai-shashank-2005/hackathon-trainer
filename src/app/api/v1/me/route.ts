import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { UpdateProfileSchema, getMeContext, updateMyProfile } from "@/modules/iam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    const ip = getClientIp(request);
    await checkSharedRateLimit({
      key: `me:get:${ip}`,
      maxRequests: 120,
      windowMs: 60_000,
    });

    const user = await requireAuthenticatedUser(request.headers);
    const me = await getMeContext(user.userId);
    return {
      userId: user.userId,
      response: jsonSuccess(me, { request_id: requestId }),
    };
  });
}

export async function PATCH(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);

    const ip = getClientIp(request);
    await checkSharedRateLimit({
      key: `me:patch:${ip}`,
      maxRequests: 30,
      windowMs: 60_000,
    });

    const user = await requireAuthenticatedUser(request.headers);
    const rawBody = await parseJsonBody(request);
    const input = UpdateProfileSchema.parse(rawBody);
    const profile = await updateMyProfile(user.userId, input);

    return {
      userId: user.userId,
      response: jsonSuccess({ profile }, { request_id: requestId }),
    };
  });
}
