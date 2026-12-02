import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getMyXpLedger } from "@/modules/gamification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  domain_id: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `me:xp:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);

    const url = new URL(request.url);
    const parsed = QuerySchema.parse({
      domain_id: url.searchParams.get("domain_id") || undefined,
      cursor: url.searchParams.get("cursor") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });
    if (parsed.domain_id) assertUuid(parsed.domain_id, "domain_id");

    const result = await getMyXpLedger(user.userId, {
      domainId: parsed.domain_id,
      cursor: parsed.cursor,
      limit: parsed.limit,
    });
    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }),
    };
  });
}
