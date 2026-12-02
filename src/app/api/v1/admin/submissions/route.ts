import { z } from "zod";
import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import { assertUuid, getClientIp, withApiHandler } from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listAdminReviewQueue } from "@/modules/submissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  status: z.enum(["pending", "under_review", "approved", "rejected", "superseded"]).optional(),
  domain_id: z.string().optional(),
  task_id: z.string().optional(),
  cohort_id: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    await checkSharedRateLimit({
      key: `admin:subs:list:${getClientIp(request)}`,
      maxRequests: 120,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const url = new URL(request.url);
    const q = QuerySchema.parse({
      status: url.searchParams.get("status") || undefined,
      domain_id: url.searchParams.get("domain_id") || undefined,
      task_id: url.searchParams.get("task_id") || undefined,
      cohort_id: url.searchParams.get("cohort_id") || undefined,
      page: url.searchParams.get("page") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });
    if (q.domain_id) assertUuid(q.domain_id, "domain_id");
    if (q.task_id) assertUuid(q.task_id, "task_id");
    if (q.cohort_id) assertUuid(q.cohort_id, "cohort_id");

    const res = await listAdminReviewQueue(user, {
      status: q.status,
      domainId: q.domain_id,
      taskId: q.task_id,
      cohortId: q.cohort_id,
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
