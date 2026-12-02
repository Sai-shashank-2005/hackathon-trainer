import { jsonSuccess } from "@/lib/api/envelope";
import { checkSharedRateLimit } from "@/lib/api/rate-limit";
import {
  assertSameOriginForMutation,
  getClientIp,
  parseJsonBody,
  withApiHandler,
} from "@/lib/api/request-security";
import { requireAuthenticatedUser } from "@/lib/auth";
import { PublishAnnouncementSchema, publishAnnouncement } from "@/modules/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withApiHandler(request, async ({ requestId }) => {
    assertSameOriginForMutation(request);
    await checkSharedRateLimit({
      key: `admin:announce:${getClientIp(request)}`,
      maxRequests: 10,
      windowMs: 60_000,
    });
    const user = await requireAuthenticatedUser(request.headers);
    const input = PublishAnnouncementSchema.parse(await parseJsonBody(request));
    const res = await publishAnnouncement(user, input);
    return {
      userId: user.userId,
      response: jsonSuccess(res, { request_id: requestId }, 201),
    };
  });
}
