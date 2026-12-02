"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState, Toast } from "@/components/ui";

export interface NotificationItem {
  id: string;
  event_type: string;
  title: string;
  body: string;
  action_url: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationsFeedClient({
  initialItems,
  initialUnreadCount,
}: {
  initialItems: NotificationItem[];
  initialUnreadCount: number;
}) {
  const router = useRouter();
  const [items, setItems] = React.useState(initialItems);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function markOneRead(id: string) {
    setError(null);
    const res = await fetch(`/api/v1/notifications/${id}/read`, { method: "POST" });
    if (!res.ok) {
      setError("Could not mark notification as read.");
      return;
    }
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    router.refresh();
  }

  async function markAllRead() {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/notifications/read-all", { method: "POST" });
      if (!res.ok) {
        setError("Could not mark all notifications as read.");
        return;
      }
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant={unreadCount > 0 ? "info" : "neutral"}>{unreadCount} unread</Badge>
        {unreadCount > 0 && (
          <Button size="sm" variant="secondary" loading={busy} onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            <span>Mark all read</span>
          </Button>
        )}
      </div>

      {error && <Toast variant="error" title="Update failed" description={error} />}

      {items.length === 0 ? (
        <EmptyState
          title="All caught up"
          description="Notifications about reviewed submissions, new tasks, and announcements appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className={`flex flex-wrap items-start justify-between gap-3 ${
                item.is_read ? "opacity-80" : "border-[var(--color-primary)]/40"
              }`}
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  {!item.is_read && <Badge variant="info">New</Badge>}
                  <span className="text-sm font-semibold text-[var(--color-primary)]">
                    {item.title}
                  </span>
                </div>
                <p className="text-sm text-[var(--color-text-secondary)]">{item.body}</p>
                <span className="text-xs text-[var(--color-text-secondary)]">
                  {new Date(item.created_at).toLocaleString()}
                </span>
              </div>
              {!item.is_read && (
                <Button size="sm" variant="ghost" onClick={() => markOneRead(item.id)}>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Mark read</span>
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
