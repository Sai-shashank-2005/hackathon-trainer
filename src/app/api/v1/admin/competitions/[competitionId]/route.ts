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
import { UpdateCompetitionSchema, updateCompetition } from "@/modules/competitions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ competitionId: string }> }
) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:comp:update:${getClientIp(request)}`,
      maxRequests: 20,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { competitionId } = await context.params;
    assertUuid(competitionId, "competitionId");
    const input = UpdateCompetitionSchema.parse(await parseJsonBody(request));
    const competition = await updateCompetition(user, competitionId, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ competition }, { request_id: requestId }),
    };
  });
}
