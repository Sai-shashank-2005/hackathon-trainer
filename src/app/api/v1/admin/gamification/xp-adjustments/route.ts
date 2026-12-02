import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { XpAdjustmentSchema, issueManualXpAdjustment } from "@/modules/gamification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:xp:adj:${getClientIp(request)}`,
      maxRequests: 20,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
    const input = XpAdjustmentSchema.parse(await parseJsonBody(request));
    const result = await issueManualXpAdjustment(user, idempotencyKey, input);
    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }, result.replayed ? 200 : 201),
    };
  });
}
