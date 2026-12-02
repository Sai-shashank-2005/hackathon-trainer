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
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_FILE_BYTES,
  createPresignedEvidenceUpload,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SignUploadSchema = z.strictObject({
  task_id: z.string().uuid(),
  file_name: z.string().trim().min(1).max(255),
  mime_type: z.enum(ALLOWED_EVIDENCE_MIME_TYPES),
  file_size_bytes: z.number().int().min(1).max(MAX_EVIDENCE_FILE_BYTES),
});

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `uploads:sign:${getClientIp(request)}`,
      maxRequests: 15,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);

    const body = SignUploadSchema.parse(await parseJsonBody(request));
    const result = await createPresignedEvidenceUpload({
      userId: user.userId,
      taskId: body.task_id,
      fileName: body.file_name,
      mimeType: body.mime_type,
      fileSizeBytes: body.file_size_bytes,
    });

    return {
      userId: user.userId,
      response: jsonSuccess(result, { request_id: requestId }),
    };
  });
}
