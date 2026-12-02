import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { CreateAchievementSchema, createAchievement } from "@/modules/gamification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:ach:create:${getClientIp(request)}`,
      maxRequests: 20,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const input = CreateAchievementSchema.parse(await parseJsonBody(request));
    const achievement = await createAchievement(user, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ achievement }, { request_id: requestId }, 201),
    };
  });
}
