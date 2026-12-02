"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Flame, Send, Upload } from "lucide-react";
import { Badge, Button, Card, Input, Toast } from "@/components/ui";

export interface SubmissionHistoryItem {
  id: string;
  status: string;
  attempt_number: number;
  github_url: string | null;
  submission_text: string | null;
  submitted_at: string;
  reviews: Array<{
    id: string;
    decision: string;
    feedback_md: string;
    created_at: string;
  }> | null;
}

export interface SubmissionPanelProps {
  taskId: string;
  questions?: Array<{ prompt: string; options: string[] }>;
  submissionFormat: string;
  unlocked: boolean;
  initialSubmissions: SubmissionHistoryItem[];
  firstBloodInfo: {
    eligible: boolean;
    bonus_xp: number;
    claimed: boolean;
    winner: { username: string | null; full_name: string | null } | null;
  };
}

export function SubmissionPanel({
  taskId,
  questions = [],
  submissionFormat,
  unlocked,
  initialSubmissions,
  firstBloodInfo,
}: SubmissionPanelProps) {
  const router = useRouter();
  const [answers, setAnswers] = React.useState<number[]>([]);
  const [githubUrl, setGithubUrl] = React.useState("");
  const [submissionText, setSubmissionText] = React.useState("");
  const [attachmentPaths, setAttachmentPaths] = React.useState<string[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [notice, setNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  const hasPendingOrApproved = initialSubmissions.some(
    (s) => s.status === "pending" || s.status === "under_review" || s.status === "approved"
  );

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setNotice(null);
    setUploading(true);

    try {
      const signRes = await fetch("/api/v1/uploads/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task_id: taskId,
          file_name: file.name,
          mime_type: file.type || "application/octet-stream",
          file_size_bytes: file.size,
        }),
      });
      const signJson = await signRes.json();
      if (!signRes.ok) {
        setNotice({
          variant: "error",
          title: "Upload signing failed",
          description: signJson?.error?.message || "File rejected.",
        });
        return;
      }

      const uploadRes = await fetch(signJson.data.upload_url as string, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });

      if (!uploadRes.ok) {
        setNotice({
          variant: "error",
          title: "Upload failed",
          description: "Object storage upload did not succeed.",
        });
        return;
      }

      setAttachmentPaths((prev) => [...prev, signJson.data.storage_path as string]);
      setNotice({
        variant: "success",
        title: "Evidence attached",
        description: `${file.name} uploaded securely.`,
      });
    } catch {
      setNotice({
        variant: "error",
        title: "Upload unavailable",
        description: "Storage service could not be reached.",
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setSubmitting(true);

    try {
      const payload: Record<string, unknown> = {};
      if (submissionFormat === "quiz_answers") payload.payload = { answers };
      if (githubUrl.trim()) payload.github_url = githubUrl.trim();
      if (submissionText.trim()) payload.submission_text = submissionText.trim();
      if (attachmentPaths.length > 0) payload.attachment_paths = attachmentPaths;

      const res = await fetch(`/api/v1/tasks/${taskId}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          variant: "error",
          title: "Submission rejected",
          description: json?.error?.message || "Please verify your evidence and subtasks.",
        });
        return;
      }

      const autoEval = json?.data?.evaluation as
        { xp_awarded?: number; first_blood_awarded?: number } | null | undefined;

      const rejected = json?.data?.submission?.status === "rejected";
      setNotice({
        variant: rejected ? "error" : "success",
        title: rejected
          ? "Keep practicing"
          : autoEval
            ? "Submission approved!"
            : "Submission queued for review",
        description: rejected
          ? "Review the learning card and try the knowledge check again. No XP was awarded."
          : autoEval
            ? `Earned ${autoEval.xp_awarded ?? 0} XP${autoEval.first_blood_awarded ? ` + ${autoEval.first_blood_awarded} First Blood XP` : ""}.`
            : "An evaluator will review your evidence shortly.",
      });
      router.refresh();
    } catch {
      setNotice({
        variant: "error",
        title: "Network error",
        description: "Unable to submit evidence right now.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {firstBloodInfo.eligible && (
        <Card className="flex items-center justify-between gap-3 border-[var(--color-accent)]/50 bg-[var(--color-bg-subtle)]">
          <div className="flex items-center gap-2.5">
            <Flame
              className="h-5 w-5 shrink-0 text-[var(--color-action-primary)]"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-[var(--color-primary)]">
                First Blood Bonus (+{firstBloodInfo.bonus_xp} XP)
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {firstBloodInfo.claimed
                  ? `Claimed by ${firstBloodInfo.winner?.full_name || firstBloodInfo.winner?.username || "a student"}`
                  : "Unclaimed — first approved submission wins!"}
              </p>
            </div>
          </div>
          <Badge variant={firstBloodInfo.claimed ? "neutral" : "first-blood"}>
            {firstBloodInfo.claimed ? "Claimed" : "Open"}
          </Badge>
        </Card>
      )}

      <Card className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-[var(--color-primary)]">Submit Evidence</h2>

        {notice && (
          <Toast variant={notice.variant} title={notice.title} description={notice.description} />
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {submissionFormat === "quiz_answers" &&
            questions.map((question, index) => (
              <fieldset
                key={question.prompt}
                disabled={!unlocked || hasPendingOrApproved || submitting}
                className="space-y-2"
              >
                <legend className="mb-2 text-sm font-semibold">
                  {index + 1}. {question.prompt}
                </legend>
                {question.options.map((option, optionIndex) => (
                  <label
                    key={option}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-[var(--color-border-subtle)] p-3 text-sm has-[:checked]:bg-[var(--color-bg-subtle)]"
                  >
                    <input
                      type="radio"
                      name={`question-${index}`}
                      required
                      checked={answers[index] === optionIndex}
                      onChange={() =>
                        setAnswers((previous) => {
                          const next = [...previous];
                          next[index] = optionIndex;
                          return next;
                        })
                      }
                    />
                    {option}
                  </label>
                ))}
              </fieldset>
            ))}
          {(submissionFormat === "github_url" || submissionFormat === "url_and_notes") && (
            <Input
              label="GitHub Repository or PR URL"
              type="url"
              name="github_url"
              placeholder="https://github.com/org/repo/pull/1"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              disabled={!unlocked || hasPendingOrApproved}
              required={submissionFormat === "github_url"}
            />
          )}

          {(submissionFormat === "text" ||
            submissionFormat === "url_and_notes" ||
            submissionFormat === "none") && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="submission-notes"
                className="text-sm font-medium text-[var(--color-text-primary)]"
              >
                {submissionFormat === "text" ? "Written response" : "Submission notes"}
              </label>
              <textarea
                id="submission-notes"
                rows={4}
                maxLength={10000}
                value={submissionText}
                onChange={(e) => setSubmissionText(e.target.value)}
                disabled={!unlocked || hasPendingOrApproved}
                placeholder="Describe your implementation, checks run, and key takeaways..."
                className="w-full rounded-[6px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3 text-sm text-[var(--color-text-primary)] disabled:opacity-60"
              />
            </div>
          )}

          {(submissionFormat === "file_upload" || submissionFormat === "url_and_notes") && (
            <div className="flex flex-col gap-2">
              <label
                htmlFor="evidence-file"
                className="text-sm font-medium text-[var(--color-text-primary)]"
              >
                Optional attachment (PNG, JPEG, PDF, TXT, ZIP up to 10 MB)
              </label>
              <label
                htmlFor="evidence-file"
                className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-[6px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-bg-subtle)]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{uploading ? "Uploading..." : "Attach file"}</span>
                <input
                  id="evidence-file"
                  type="file"
                  accept="image/png,image/jpeg,application/pdf,text/plain,application/zip"
                  onChange={handleFileSelect}
                  disabled={!unlocked || hasPendingOrApproved || uploading}
                  className="sr-only"
                />
              </label>
              {attachmentPaths.length > 0 && (
                <p className="text-xs text-[var(--color-success-fg)]">
                  {attachmentPaths.length} attachment(s) ready.
                </p>
              )}
            </div>
          )}

          <Button type="submit" loading={submitting} disabled={!unlocked || hasPendingOrApproved}>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>
              {hasPendingOrApproved ? "Submission already active or approved" : "Submit evidence"}
            </span>
          </Button>
        </form>
      </Card>

      {initialSubmissions.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h3 className="text-base font-semibold text-[var(--color-primary)]">
            Submission History
          </h3>
          <div className="flex flex-col gap-3">
            {initialSubmissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-[8px] border border-[var(--color-border-subtle)] p-3 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--color-primary)]">
                    Attempt #{sub.attempt_number}
                  </span>
                  <Badge
                    variant={
                      sub.status === "approved"
                        ? "success"
                        : sub.status === "rejected"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {sub.status}
                  </Badge>
                </div>
                {sub.github_url && (
                  <p className="mt-1 truncate text-xs font-mono text-[var(--color-text-secondary)]">
                    {sub.github_url}
                  </p>
                )}
                {sub.reviews && sub.reviews.length > 0 && (
                  <div className="mt-2 rounded-[6px] bg-[var(--color-bg-canvas)] p-2.5 text-xs">
                    <p className="font-semibold text-[var(--color-primary)]">
                      Evaluator Feedback ({sub.reviews[0]?.decision}):
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap text-[var(--color-text-secondary)]">
                      {sub.reviews[0]?.feedback_md}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
