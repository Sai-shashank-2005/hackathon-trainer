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
import {
  CreateSubmissionSchema,
  listMyTaskSubmissions,
  submitTaskEvidence,
} from "@/modules/submissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ taskId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `subs:list:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { taskId } = await context.params;
    assertUuid(taskId, "taskId");

    const items = await listMyTaskSubmissions(user.userId, taskId);
    return {
      userId: user.userId,
      response: jsonSuccess({ items }, { request_id: requestId }),
    };
  });
}

export async function POST(request: Request, context: { params: Promise<{ taskId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `subs:create:${getClientIp(request)}`,
      maxRequests: 10,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { taskId } = await context.params;
    assertUuid(taskId, "taskId");

    const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
    const body = CreateSubmissionSchema.parse(await parseJsonBody(request));
    const result = await submitTaskEvidence(user.userId, taskId, idempotencyKey, body);

    return {
      userId: user.userId,
      response: jsonSuccess(
        {
          submission: result.submission,
          evaluation: result.evaluation,
          replayed: result.replayed,
        },
        { request_id: requestId },
        result.replayed ? 200 : 201
      ),
    };
  });
}
