import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { ImportStudentsCsvSchema, importStudentsCsv } from "@/modules/students";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:students:import:${getClientIp(request)}`,
      maxRequests: 5,
      windowMs: 3_600_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const input = ImportStudentsCsvSchema.parse(await parseJsonBody(request));
    const result = await importStudentsCsv(user, input);

    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }),
    };
  });
}
