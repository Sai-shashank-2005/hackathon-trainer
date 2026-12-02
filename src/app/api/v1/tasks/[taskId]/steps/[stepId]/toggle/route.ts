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
import { ToggleStepSchema, toggleTaskStep } from "@/modules/progress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ taskId: string; stepId: string }> }
) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `steps:toggle:${getClientIp(request)}`,
      maxRequests: 60,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { taskId, stepId } = await context.params;
    assertUuid(taskId, "taskId");
    assertUuid(stepId, "stepId");

    const body = ToggleStepSchema.parse(await parseJsonBody(request));
    const result = await toggleTaskStep(user.userId, taskId, stepId, body.completed);

    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }),
    };
  });
}
