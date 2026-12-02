import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listDomains } from "@/modules/domains";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  status: z.enum(["draft", "published", "coming_soon", "archived"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `domains:list:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);

    const url = new URL(request.url);
    const query = QuerySchema.parse({
      status: url.searchParams.get("status") || undefined,
      page: url.searchParams.get("page") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });

    const result = await listDomains(user.userId, query);
    return {
      userId: user.userId,
      response: jsonSuccess(
        { items: result.items },
        { request_id: requestId, pagination: result.pagination }
      ),
    };
  });
}
