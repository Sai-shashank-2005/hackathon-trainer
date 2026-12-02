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
import { ReplaceTaskStepsSchema, replaceTaskSteps } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ taskId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:tasks:steps:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { taskId } = await context.params;
    assertUuid(taskId, "taskId");
    const input = ReplaceTaskStepsSchema.parse(await parseJsonBody(request));
    const steps = await replaceTaskSteps(user, taskId, input.steps);
    return {
      userId: user.userId,
      response: jsonSuccess({ steps }, { request_id: requestId }, 201),
    };
  });
}
