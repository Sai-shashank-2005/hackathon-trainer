"use client";

import * as React from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

export function NotificationBell() {
  const [unreadCount, setUnreadCount] = React.useState(0);

  React.useEffect(() => {
    let active = true;

    fetch("/api/v1/notifications?unread_only=true&limit=1")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && typeof json?.data?.unread_count === "number") {
          setUnreadCount(json.data.unread_count);
        }
      })
      .catch(() => {});

    if (typeof EventSource === "undefined") {
      return () => {
        active = false;
      };
    }

    const source = new EventSource("/api/v1/notifications/stream");
    source.addEventListener("notification", () => {
      if (active) {
        setUnreadCount((c) => c + 1);
      }
    });

    return () => {
      active = false;
      source.close();
    };
  }, []);

  return (
    <Link
      href="/notifications"
      aria-label={`Notifications (${unreadCount} unread)`}
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-primary)] hover:bg-[var(--color-bg-subtle)]"
    >
      <Bell className="h-4 w-4" aria-hidden="true" />
      {unreadCount > 0 && (
        <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--color-action-primary)] px-1 text-[10px] font-bold text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
