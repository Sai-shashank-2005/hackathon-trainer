"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button, Toast } from "@/components/ui";

export interface MarkCardReadButtonProps {
  cardId: string;
  initialReadAt: string | null;
}

export function MarkCardReadButton({ cardId, initialReadAt }: MarkCardReadButtonProps) {
  const router = useRouter();
  const [readAt, setReadAt] = React.useState(initialReadAt);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleMarkRead() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/content-cards/${cardId}/read`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || "Could not mark card as read.");
        return;
      }
      setReadAt(json?.data?.read_at ?? new Date().toISOString());
      router.refresh();
    } catch {
      setError("Network error while saving reading progress.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Toast variant="error" title="Save failed" description={error} />}
      <Button
        type="button"
        variant={readAt ? "secondary" : "primary"}
        loading={loading}
        disabled={Boolean(readAt)}
        onClick={handleMarkRead}
      >
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        <span>{readAt ? "Marked as read" : "Mark as read"}</span>
      </Button>
    </div>
  );
}
