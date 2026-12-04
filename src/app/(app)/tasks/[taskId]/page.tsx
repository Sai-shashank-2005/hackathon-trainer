import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Lock } from "lucide-react";
import { SubmissionPanel } from "@/components/tasks/submission-panel";
import { TaskChecklist } from "@/components/tasks/task-checklist";
import { TerminalLabWorkspace } from "@/components/tasks/terminal-lab-workspace";
import { Badge, Card } from "@/components/ui";
import { AppError } from "@/lib/api/errors";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getTaskFirstBlood } from "@/modules/gamification";
import { listMyTaskSubmissions } from "@/modules/submissions";
import { getTaskWorkspace } from "@/modules/tasks";

export const dynamic = "force-dynamic";

export default async function TaskWorkspacePage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = await params;
  const user = await requireAuthenticatedUser();

  let workspace;
  try {
    workspace = await getTaskWorkspace(user.userId, taskId, { allowLockedPreview: true });
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") {
      notFound();
    }
    throw err;
  }

  const { task, version, steps, resources, prerequisites, progress, access } = workspace;
  const [submissions, firstBlood] = await Promise.all([
    listMyTaskSubmissions(user.userId, taskId),
    getTaskFirstBlood(user.userId, taskId),
  ]);
  const terminalLabId =
    typeof version?.verification_config?.terminal_lab === "string"
      ? version.verification_config.terminal_lab
      : null;

  const extraCards = (
    <>
      <TaskChecklist taskId={task.id} initialSteps={steps} disabled={!access.unlocked} />

      {resources.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-[var(--color-primary)]">Resources</h2>
          <ul className="flex flex-col gap-2">
            {resources.map(
              (res: { id: string; title: string; url: string; resource_type: string }) => (
                <li key={res.id}>
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-[6px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm text-[var(--color-primary)] hover:bg-[var(--color-bg-canvas)]"
                  >
                    <span>{res.title}</span>
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              )
            )}
          </ul>
        </Card>
      )}

      {prerequisites.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-[var(--color-primary)]">Prerequisites</h2>
          <ul className="flex flex-col gap-2">
            {prerequisites.map(
              (p: {
                id: string;
                title: string;
                prerequisite_type: string;
                progress_status: string;
              }) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--color-border-subtle)] px-3 py-2 text-xs"
                >
                  <Link href={`/tasks/${p.id}`} className="font-medium hover:underline">
                    {p.title}
                  </Link>
                  <Badge variant={p.progress_status === "completed" ? "success" : "neutral"}>
                    {p.prerequisite_type}
                  </Badge>
                </li>
              )
            )}
          </ul>
        </Card>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link
            href={`/domains/${task.domain_slug}`}
            className="text-sm font-medium text-[var(--color-action-primary)] hover:underline"
          >
            Back to {task.domain_title} · Level {task.level_number}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)]">
            {task.title}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{task.xp_reward} XP</Badge>
          {task.is_first_blood_eligible && task.first_blood_bonus_xp > 0 && (
            <Badge variant="first-blood">+{task.first_blood_bonus_xp} First Blood</Badge>
          )}
          <Badge variant={progress.status === "completed" ? "success" : "info"}>
            {progress.status.replace("_", " ")}
          </Badge>
        </div>
      </div>

      {!access.unlocked && (
        <Card className="border-[var(--color-warning-fg)]/40 bg-[var(--color-warning-bg)]">
          <div className="flex items-start gap-3 text-[var(--color-warning-fg)]">
            <Lock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold">{access.lockReason}</p>
              {access.unmetRequiredPrereqs.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {access.unmetRequiredPrereqs.map((p) => (
                    <Link
                      key={p.id}
                      href={`/tasks/${p.id}`}
                      className="text-xs font-semibold underline"
                    >
                      Complete: {p.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {terminalLabId ? (
        <TerminalLabWorkspace
          taskId={task.id}
          labId={terminalLabId}
          instructionsMd={version?.instructions_md || task.summary || "Follow the lab objectives."}
          objectivesMd={version?.objectives_md ?? null}
          completionCriteriaMd={version?.completion_criteria_md ?? null}
          hintsMd={version?.hints_md ?? null}
          xpReward={task.xp_reward}
          unlocked={access.unlocked}
          isCompleted={progress.status === "completed"}
          firstBloodInfo={firstBlood}
          leftExtra={extraCards}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <Card className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold text-[var(--color-primary)]">Instructions</h2>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-primary)]">
                {version?.instructions_md || task.summary || "Follow the steps below."}
              </p>
              {version?.objectives_md && (
                <div className="border-t border-[var(--color-border-subtle)] pt-3">
                  <h3 className="mb-1 text-sm font-semibold text-[var(--color-primary)]">
                    Objectives
                  </h3>
                  <p className="whitespace-pre-wrap text-sm text-[var(--color-text-secondary)]">
                    {version.objectives_md}
                  </p>
                </div>
              )}
              {version?.completion_criteria_md && (
                <div className="border-t border-[var(--color-border-subtle)] pt-3">
                  <h3 className="mb-1 text-sm font-semibold text-[var(--color-primary)]">
                    Completion Criteria
                  </h3>
                  <p className="whitespace-pre-wrap text-sm text-[var(--color-text-secondary)]">
                    {version.completion_criteria_md}
                  </p>
                </div>
              )}
            </Card>

            <TaskChecklist taskId={task.id} initialSteps={steps} disabled={!access.unlocked} />
          </div>

          <div className="flex flex-col gap-5 lg:col-span-5">
            <SubmissionPanel
              questions={version?.verification_config?.questions ?? []}
              taskId={task.id}
              submissionFormat={task.submission_format}
              unlocked={access.unlocked}
              initialSubmissions={submissions}
              firstBloodInfo={firstBlood}
            />

            {resources.length > 0 && (
              <Card className="flex flex-col gap-3">
                <h2 className="text-base font-semibold text-[var(--color-primary)]">Resources</h2>
                <ul className="flex flex-col gap-2">
                  {resources.map(
                    (res: { id: string; title: string; url: string; resource_type: string }) => (
                      <li key={res.id}>
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between rounded-[6px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm text-[var(--color-primary)] hover:bg-[var(--color-bg-canvas)]"
                        >
                          <span>{res.title}</span>
                          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </a>
                      </li>
                    )
                  )}
                </ul>
              </Card>
            )}

            {prerequisites.length > 0 && (
              <Card className="flex flex-col gap-3">
                <h2 className="text-base font-semibold text-[var(--color-primary)]">
                  Prerequisites
                </h2>
                <ul className="flex flex-col gap-2">
                  {prerequisites.map(
                    (p: {
                      id: string;
                      title: string;
                      prerequisite_type: string;
                      progress_status: string;
                    }) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--color-border-subtle)] px-3 py-2 text-xs"
                      >
                        <Link href={`/tasks/${p.id}`} className="font-medium hover:underline">
                          {p.title}
                        </Link>
                        <Badge variant={p.progress_status === "completed" ? "success" : "neutral"}>
                          {p.prerequisite_type}
                        </Badge>
                      </li>
                    )
                  )}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
