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
import { ReviewSubmissionSchema, reviewStudentSubmission } from "@/modules/submissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ submissionId: string }> }
) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:subs:review:${getClientIp(request)}`,
      maxRequests: 60,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { submissionId } = await context.params;
    assertUuid(submissionId, "submissionId");

    const input = ReviewSubmissionSchema.parse(await parseJsonBody(request));
    const result = await reviewStudentSubmission(user, submissionId, input);
    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }),
    };
  });
}
