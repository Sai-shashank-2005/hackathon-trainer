import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getTaskFirstBlood } from "@/modules/gamification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ taskId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `fb:get:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { taskId } = await context.params;
    assertUuid(taskId, "taskId");

    const data = await getTaskFirstBlood(user.userId, taskId);
    return {
      userId: user.userId,
      response: jsonSuccess(data, { request_id: requestId }),
    };
  });
}
