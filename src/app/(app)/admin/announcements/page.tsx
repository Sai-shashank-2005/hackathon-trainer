import { AnnouncementsComposerClient } from "@/components/admin/announcements-client";
import { requireAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminAnnouncementsPage() {
  const user = await requireAuthenticatedUser();
  const allowed =
    user.roles.includes("event_manager") ||
    user.roles.includes("training_admin") ||
    user.roles.includes("super_admin");

  if (!allowed) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        Announcement publishing requires event_manager, training_admin, or super_admin access.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Announcements</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Broadcast targeted notifications to active learners with preference enforcement.
        </p>
      </header>
      <AnnouncementsComposerClient />
    </div>
  );
}
