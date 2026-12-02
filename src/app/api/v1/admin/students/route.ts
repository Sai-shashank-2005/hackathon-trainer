import { z } from "zod";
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
import { CreateStudentSchema, listAdminStudents, provisionSingleStudent } from "@/modules/students";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  status: z.enum(["invited", "active", "suspended", "deactivated"]).optional(),
  cohort_id: z.string().optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `admin:students:list:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const q = QuerySchema.parse({
      status: url.searchParams.get("status") || undefined,
      cohort_id: url.searchParams.get("cohort_id") || undefined,
      q: url.searchParams.get("q") || undefined,
      page: url.searchParams.get("page") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });
    if (q.cohort_id) assertUuid(q.cohort_id, "cohort_id");

    const res = await listAdminStudents(user, {
      status: q.status,
      cohortId: q.cohort_id,
      q: q.q,
      page: q.page,
      limit: q.limit,
    });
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
      key: `admin:students:create:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const input = CreateStudentSchema.parse(await parseJsonBody(request));
    const student = await provisionSingleStudent(user, input);

    return {
      userId: user.userId,
      response: jsonSuccess({ student }, { request_id: requestId }, 201),
    };
  });
}
