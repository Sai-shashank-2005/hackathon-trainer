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
import { UpdateStudentStatusSchema, updateStudentStatus } from "@/modules/students";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ studentId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:students:status:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const { studentId } = await context.params;
    assertUuid(studentId, "studentId");

    const input = UpdateStudentStatusSchema.parse(await parseJsonBody(request));
    const profile = await updateStudentStatus(user, studentId, input);

    return {
      userId: user.userId,
      response: jsonSuccess({ profile }, { request_id: requestId }),
    };
  });
}
