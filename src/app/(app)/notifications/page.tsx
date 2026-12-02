import { NotificationsFeedClient } from "@/components/notifications/notifications-feed-client";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listMyNotifications } from "@/modules/notifications";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireAuthenticatedUser();
  const res = await listMyNotifications(user.userId, { limit: 50 });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
          Notifications
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Real-time alerts for evaluations, new curriculum releases, competitions, and
          announcements.
        </p>
      </header>

      <NotificationsFeedClient
        initialItems={res.items as never}
        initialUnreadCount={res.unread_count}
      />
    </div>
  );
}
