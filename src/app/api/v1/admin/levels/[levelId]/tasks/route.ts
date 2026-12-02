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
import { CreateTaskSchema, createTaskWithVersion } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ levelId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:tasks:create:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { levelId } = await context.params;
    assertUuid(levelId, "levelId");
    const input = CreateTaskSchema.parse(await parseJsonBody(request));
    const result = await createTaskWithVersion(user, levelId, input);
    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }, 201),
    };
  });
}
