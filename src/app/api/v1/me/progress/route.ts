import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getMyProgressSummary } from "@/modules/progress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `me:progress:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const rawDomainId = url.searchParams.get("domain_id");
    const domainId = rawDomainId ? assertUuid(rawDomainId, "domain_id") : undefined;

    const progress = await getMyProgressSummary(user.userId, domainId);
    return {
      userId: user.userId,
      response: jsonSuccess(progress, { request_id: requestId }),
    };
  });
}
