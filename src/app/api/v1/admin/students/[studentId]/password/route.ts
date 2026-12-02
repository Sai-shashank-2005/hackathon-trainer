import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  assertUuid,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { SetStudentPasswordSchema, setStudentPassword } from "@/modules/students/password-service";

export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ studentId: string }> }) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    const actor = await requireAuthenticatedUser(request.headers);
    await checkSharedRateLimit({
      key: `admin-password:${actor.userId}`,
      maxRequests: 10,
      windowMs: 900_000,
    });
    const { studentId } = await context.params;
    assertUuid(studentId, "studentId");
    const result = await setStudentPassword(
      actor,
      studentId,
      SetStudentPasswordSchema.parse(await parseJsonBody(request))
    );
    const response = jsonSuccess(result, { request_id: requestId });
    response.headers.set("Cache-Control", "no-store");
    return { userId: actor.userId, response };
  });
}
