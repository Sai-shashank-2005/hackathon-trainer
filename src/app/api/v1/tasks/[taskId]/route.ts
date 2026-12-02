import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getTaskWorkspace } from "@/modules/tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ taskId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `tasks:get:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { taskId } = await context.params;
    assertUuid(taskId, "taskId");

    const workspace = await getTaskWorkspace(user.userId, taskId);
    return {
      userId: user.userId,
      response: jsonSuccess(workspace, { request_id: requestId }),
    };
  });
}
