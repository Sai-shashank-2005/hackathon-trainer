"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { Badge, Button, Card, EmptyState, Toast } from "@/components/ui";

export interface QueueItem {
  id: string;
  task_title: string;
  domain_title: string;
  student_name: string | null;
  student_username: string | null;
  status: string;
  github_url: string | null;
  submission_text: string | null;
  submitted_at: string;
}

export function ReviewQueueClient({ initialItems }: { initialItems: QueueItem[] }) {
  const router = useRouter();
  const [items, setItems] = React.useState(initialItems);
  const [selected, setSelected] = React.useState<QueueItem | null>(initialItems[0] ?? null);
  const [feedback, setFeedback] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  async function handleReview(decision: "approved" | "rejected" | "changes_requested") {
    if (!selected) return;
    if (!feedback.trim()) {
      setNotice({
        variant: "error",
        title: "Feedback required",
        description: "Provide review feedback before submitting a decision.",
      });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/submissions/${selected.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, feedback_md: feedback.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          variant: "error",
          title: "Review failed",
          description: json?.error?.message || "Could not record review.",
        });
        return;
      }

      const remaining = items.filter((item) => item.id !== selected.id);
      setItems(remaining);
      setSelected(remaining[0] ?? null);
      setFeedback("");
      setNotice({
        variant: "success",
        title: `Submission ${decision}`,
        description: `Awarded ${json?.data?.xp_awarded ?? 0} XP.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {notice && (
        <Toast variant={notice.variant} title={notice.title} description={notice.description} />
      )}

      {items.length === 0 ? (
        <EmptyState
          title="Inbox zero"
          description="No pending submissions waiting in your review queue."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-2 lg:col-span-5">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item)}
                className={`flex flex-col gap-1 rounded-[10px] border p-3 text-left transition-colors ${
                  selected?.id === item.id
                    ? "border-[var(--color-primary)] bg-[var(--color-bg-subtle)]"
                    : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--color-primary)]">
                    {item.task_title}
                  </span>
                  <Badge variant="warning">{item.status}</Badge>
                </div>
                <span className="text-xs text-[var(--color-text-secondary)]">
                  {item.student_name || item.student_username || "Student"} · {item.domain_title}
                </span>
              </button>
            ))}
          </div>

          {selected && (
            <Card className="flex flex-col gap-4 lg:col-span-7">
              <div className="border-b border-[var(--color-border-subtle)] pb-3">
                <h2 className="text-lg font-semibold text-[var(--color-primary)]">
                  {selected.task_title}
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Submitted by {selected.student_name || selected.student_username || "Student"} on{" "}
                  {new Date(selected.submitted_at).toLocaleString()}
                </p>
              </div>

              {selected.github_url && (
                <div>
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    Repository / PR URL
                  </p>
                  <a
                    href={selected.github_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-mono text-[var(--color-action-primary)] underline"
                  >
                    {selected.github_url}
                  </a>
                </div>
              )}

              {selected.submission_text && (
                <div>
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    Student Notes
                  </p>
                  <p className="mt-1 whitespace-pre-wrap rounded-[6px] bg-[var(--color-bg-canvas)] p-3 text-sm">
                    {selected.submission_text}
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="review-feedback"
                  className="text-sm font-medium text-[var(--color-text-primary)]"
                >
                  Evaluator Feedback
                </label>
                <textarea
                  id="review-feedback"
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Provide specific, actionable review comments..."
                  className="w-full rounded-[6px] border border-[var(--color-border-subtle)] p-3 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="primary"
                  loading={busy}
                  onClick={() => handleReview("approved")}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Approve &amp; Award XP</span>
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  loading={busy}
                  onClick={() => handleReview("changes_requested")}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Request Changes</span>
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
