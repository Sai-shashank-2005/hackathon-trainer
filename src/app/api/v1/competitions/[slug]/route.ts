import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getCompetitionBySlug } from "@/modules/competitions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `comp:get:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { slug } = await context.params;
    const data = await getCompetitionBySlug(user.userId, slug);
    return {
      userId: user.userId,
      response: jsonSuccess(data, { request_id: requestId }),
    };
  });
}
