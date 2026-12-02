"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Toast } from "@/components/ui";

export function AnnouncementsComposerClient() {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [bodyMd, setBodyMd] = React.useState("");
  const [priority, setPriority] = React.useState<"normal" | "important" | "urgent">("normal");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body_md: bodyMd.trim(),
          target_type: "all",
          priority,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          variant: "error",
          title: "Publish failed",
          description: json?.error?.message || "Could not publish announcement.",
        });
        return;
      }
      setTitle("");
      setBodyMd("");
      setNotice({
        variant: "success",
        title: "Announcement published",
        description: `Delivered to ${json.data.recipient_count} active learners.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-[var(--color-primary)]">
        Publish Platform Announcement
      </h2>
      {notice && (
        <Toast variant={notice.variant} title={notice.title} description={notice.description} />
      )}
      <form onSubmit={handlePublish} className="flex flex-col gap-4">
        <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ann-priority" className="text-sm font-medium">
            Priority
          </label>
          <select
            id="ann-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as "normal" | "important" | "urgent")}
            className="h-10 rounded-[6px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-sm"
          >
            <option value="normal">Normal</option>
            <option value="important">Important</option>
            <option value="urgent">Urgent (bypasses opt-out)</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ann-body" className="text-sm font-medium">
            Message
          </label>
          <textarea
            id="ann-body"
            rows={4}
            value={bodyMd}
            onChange={(e) => setBodyMd(e.target.value)}
            required
            className="w-full rounded-[6px] border border-[var(--color-border-subtle)] p-3 text-sm"
          />
        </div>
        <Button type="submit" loading={busy}>
          Publish announcement
        </Button>
      </form>
    </Card>
  );
}
