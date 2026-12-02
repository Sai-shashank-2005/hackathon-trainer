import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { CreateCohortSchema, createCohort, listCohorts } from "@/modules/students";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  is_active: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `admin:cohorts:list:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const q = QuerySchema.parse({
      page: url.searchParams.get("page") || undefined,
      limit: url.searchParams.get("limit") || undefined,
      is_active: url.searchParams.get("is_active") || undefined,
    });
    const res = await listCohorts(user, { page: q.page, limit: q.limit, isActive: q.is_active });
    return {
      userId: user.userId,
      response: jsonSuccess(
        { items: res.items },
        { request_id: requestId, pagination: res.pagination }
      ),
    };
  });
}

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:cohorts:create:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const input = CreateCohortSchema.parse(await parseJsonBody(request));
    const cohort = await createCohort(user, input);
    return {
      userId: user.userId,
      response: jsonSuccess({ cohort }, { request_id: requestId }, 201),
    };
  });
}
