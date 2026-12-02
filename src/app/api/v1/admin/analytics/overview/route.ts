import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getAdminAnalyticsOverview } from "@/modules/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  window_days: z.coerce
    .number()
    .int()
    .refine((v) => v === 7 || v === 30 || v === 90, "window_days must be 7, 30, or 90")
    .default(7),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `admin:analytics:${getClientIp(request)}`,
      maxRequests: 60,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const q = QuerySchema.parse({
      window_days: url.searchParams.get("window_days") || undefined,
    });
    const res = await getAdminAnalyticsOverview(user, q.window_days);
    return {
      userId: user.userId,
      response: jsonSuccess(res, { request_id: requestId }),
    };
  });
}
