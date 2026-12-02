"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckSquare, Square } from "lucide-react";
import { Badge, Card, Toast } from "@/components/ui";

export interface TaskStepItem {
  id: string;
  step_number: number;
  title: string;
  instructions_md: string | null;
  is_required: boolean;
  completed: boolean;
}

export interface TaskChecklistProps {
  taskId: string;
  initialSteps: TaskStepItem[];
  disabled?: boolean;
}

export function TaskChecklist({ taskId, initialSteps, disabled = false }: TaskChecklistProps) {
  const router = useRouter();
  const [steps, setSteps] = React.useState(initialSteps);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function toggleStep(step: TaskStepItem) {
    if (disabled || busyId) return;
    setError(null);
    setBusyId(step.id);
    const nextCompleted = !step.completed;

    try {
      const res = await fetch(`/api/v1/tasks/${taskId}/steps/${step.id}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: nextCompleted }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || "Could not update subtask.");
        return;
      }

      setSteps((prev) =>
        prev.map((item) => (item.id === step.id ? { ...item, completed: nextCompleted } : item))
      );
      router.refresh();
    } catch {
      setError("Network error while toggling subtask.");
    } finally {
      setBusyId(null);
    }
  }

  if (steps.length === 0) {
    return null;
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-[var(--color-primary)]">Subtasks Checklist</h2>
        <Badge variant="neutral">
          {steps.filter((s) => s.completed).length} / {steps.length} done
        </Badge>
      </div>

      {error && <Toast variant="error" title="Update failed" description={error} />}

      <ul className="flex flex-col gap-2">
        {steps.map((step) => (
          <li key={step.id}>
            <button
              type="button"
              disabled={disabled || busyId === step.id}
              onClick={() => toggleStep(step)}
              className="flex w-full items-start gap-3 rounded-[8px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3 text-left transition-colors hover:bg-[var(--color-bg-canvas)] disabled:opacity-60"
            >
              {step.completed ? (
                <CheckSquare
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-success-fg)]"
                  aria-hidden="true"
                />
              ) : (
                <Square
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-text-secondary)]"
                  aria-hidden="true"
                />
              )}
              <div className="flex flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-sm font-medium ${
                      step.completed
                        ? "text-[var(--color-text-secondary)] line-through"
                        : "text-[var(--color-text-primary)]"
                    }`}
                  >
                    {step.step_number}. {step.title}
                  </span>
                  {step.is_required && <Badge variant="info">Required</Badge>}
                </div>
                {step.instructions_md && (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {step.instructions_md}
                  </p>
                )}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
