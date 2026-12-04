import Link from "next/link";
import { CheckCircle2, Compass, Rocket, Trophy } from "lucide-react";
import { Badge, buttonClassName, Card } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getDomainDetailBySlug } from "@/modules/domains";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await requireAuthenticatedUser();
  let detail;
  try {
    detail = await getDomainDetailBySlug(user.userId, "devquest-orientation");
  } catch {
    detail = null;
  }

  const level = detail?.levels[0];
  const practiceTask = level?.tasks[0];
  const completedOnboarding = Boolean(user.profile.onboarding_completed_at);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Badge variant={completedOnboarding ? "success" : "first-blood"}>
            {completedOnboarding ? "Orientation Completed" : "10–15 min Onboarding"}
          </Badge>
          <Badge variant="info">Step-by-Step Tour</Badge>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
          Welcome to DEVQUEST Orientation
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Learn how domains, content cards, subtasks, XP, and First Blood work, then complete your
          25 XP setup task.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4">
        <Card className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
            <Compass className="h-4 w-4 text-[var(--color-action-primary)]" aria-hidden="true" />
            <span>Step 1: How DEVQUEST Works</span>
          </div>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Technical tracks are organized as <strong>Domains</strong> containing progressive{" "}
            <strong>Levels</strong>. Each level pairs focused <strong>Content Cards</strong> with
            practical <strong>Tasks</strong> verified automatically or by mentors.
          </p>
        </Card>

        <Card className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
            <Trophy className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
            <span>Step 2: XP, First Blood &amp; Leaderboards</span>
          </div>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Approved tasks grant Base XP once per task. Eligible tasks also reward{" "}
            <strong>First Blood</strong> to the very first valid submission. Weekly XP resets every
            Monday at 00:00 IST while total XP stays permanent.
          </p>
        </Card>

        {level && level.cards.length > 0 && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-[var(--color-primary)]">
              Orientation Reading Cards
            </h2>
            <div className="flex flex-col gap-2">
              {level.cards.map((card) => (
                <Link
                  key={card.id}
                  href={`/domains/devquest-orientation/cards/${card.slug}`}
                  className="flex items-center justify-between rounded-[8px] border border-[var(--color-border-subtle)] p-3 hover:bg-[var(--color-bg-canvas)]"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--color-primary)]">{card.title}</p>
                    <p className="text-xs text-[var(--color-text-secondary)]">{card.summary}</p>
                  </div>
                  <Badge variant={card.is_read ? "success" : "neutral"}>
                    {card.is_read ? "Read" : `${card.estimated_minutes} min`}
                  </Badge>
                </Link>
              ))}
            </div>
          </Card>
        )}

        <Card className="flex flex-col gap-4 border-[var(--color-primary)]/30">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-semibold text-[var(--color-primary)]">
              <Rocket className="h-4 w-4 text-[var(--color-action-primary)]" aria-hidden="true" />
              <span>Step 3: First Practice Task</span>
            </div>
            <Badge variant="first-blood">25 XP</Badge>
          </div>
          <p className="text-sm text-[var(--color-text-secondary)]">
            {practiceTask
              ? practiceTask.summary
              : "Complete your profile setup and submit your cohort goal to earn your first 25 XP."}
          </p>
          <div className="flex flex-wrap gap-3">
            {practiceTask && (
              <Link
                href={`/tasks/${practiceTask.id}`}
                className={buttonClassName({ variant: "primary" })}
              >
                {practiceTask.progress_status === "completed" ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Review completed practice task</span>
                  </>
                ) : (
                  <span>Open practice task</span>
                )}
              </Link>
            )}
            <Link href="/domains/github" className={buttonClassName({ variant: "secondary" })}>
              Jump to GitHub Domain
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
