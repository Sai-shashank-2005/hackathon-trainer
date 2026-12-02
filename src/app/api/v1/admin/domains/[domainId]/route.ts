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
import { UpdateDomainSchema, updateDomain } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ domainId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:domains:update:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { domainId } = await context.params;
    assertUuid(domainId, "domainId");
    const input = UpdateDomainSchema.parse(await parseJsonBody(request));
    const domain = await updateDomain(user, domainId, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ domain }, { request_id: requestId }),
    };
  });
}
