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
import { CreateLevelSchema, createLevel } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ domainId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:levels:create:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { domainId } = await context.params;
    assertUuid(domainId, "domainId");
    const input = CreateLevelSchema.parse(await parseJsonBody(request));
    const level = await createLevel(user, domainId, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ level }, { request_id: requestId }, 201),
    };
  });
}
