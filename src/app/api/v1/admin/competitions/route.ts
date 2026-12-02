import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { CreateCompetitionSchema, createCompetition } from "@/modules/competitions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:comp:create:${getClientIp(request)}`,
      maxRequests: 20,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const input = CreateCompetitionSchema.parse(await parseJsonBody(request));
    const competition = await createCompetition(user, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ competition }, { request_id: requestId }, 201),
    };
  });
}
