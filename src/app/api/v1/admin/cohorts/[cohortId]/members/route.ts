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
import { UpdateCohortMembersSchema, updateCohortMembers } from "@/modules/students";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ cohortId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:cohorts:members:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { cohortId } = await context.params;
    assertUuid(cohortId, "cohortId");

    const input = UpdateCohortMembersSchema.parse(await parseJsonBody(request));
    const result = await updateCohortMembers(user, cohortId, input);
    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }),
    };
  });
}
