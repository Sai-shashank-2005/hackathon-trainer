import { ReviewQueueClient } from "@/components/admin/review-queue-client";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listAdminReviewQueue } from "@/modules/submissions";

export const dynamic = "force-dynamic";

export default async function AdminSubmissionsPage() {
  const user = await requireAuthenticatedUser();
  const queue = await listAdminReviewQueue(user, { status: "pending", limit: 50 });

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Submission Review Queue</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Review pending evidence and atomically grant XP and First Blood awards.
        </p>
      </header>

      <ReviewQueueClient initialItems={queue.items as never} />
    </div>
  );
}
