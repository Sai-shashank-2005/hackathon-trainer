import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, CheckCircle2, HelpCircle, Lock, Terminal } from "lucide-react";
import { Badge, buttonClassName, Card } from "@/components/ui";
import { AppError } from "@/lib/api/errors";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getDomainDetailBySlug } from "@/modules/domains";

export const dynamic = "force-dynamic";

export default async function DomainDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireAuthenticatedUser();

  let detail;
  try {
    detail = await getDomainDetailBySlug(user.userId, slug);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") {
      notFound();
    }
    throw err;
  }

  const { domain, domain_xp, levels } = detail;

  if (domain.status === "coming_soon") {
    return (
      <div className="flex flex-col gap-6">
        <Link
          href="/domains"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Domains</span>
        </Link>
        <Card className="flex flex-col gap-3 border-dashed opacity-85">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Locked Track</span>
          </div>
          <h1 className="text-2xl font-bold text-[var(--color-primary)]">{domain.title}</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{domain.description}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div className="flex flex-col gap-2">
          <Link
            href="/domains"
            className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Domains</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
            {domain.title}
          </h1>
          <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
            {domain.description}
          </p>
        </div>
        <Badge variant="first-blood" className="px-3 py-1 text-xs">
          {domain_xp} XP
        </Badge>
      </div>

      <div className="flex flex-col gap-4">
        {levels.map((level) => {
          const theoryTasks = level.tasks.filter(
            (t) => t.task_type === "quiz" || t.task_type === "reading"
          );
          const practicalTasks = level.tasks.filter(
            (t) => t.task_type !== "quiz" && t.task_type !== "reading"
          );

          return (
            <Card
              key={level.id}
              className={`flex flex-col gap-4 ${level.unlocked ? "" : "opacity-75"}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-action-brand)]">
                    Level {level.level_number}
                  </span>
                  <h2 className="text-base font-semibold text-[var(--color-primary)]">
                    {level.title}
                  </h2>
                </div>
                {!level.unlocked && (
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-secondary)]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{level.unlock_reason ?? "Locked"}</span>
                  </span>
                )}
              </div>

              {(level.cards.length > 0 || theoryTasks.length > 0) && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                    Theory
                  </span>
                  <div className="divide-y divide-[var(--color-border-subtle)] rounded-[8px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)]/60">
                    {level.cards.map((card) => (
                      <Link
                        key={card.id}
                        href={`/domains/${domain.slug}/cards/${card.slug}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors hover:bg-[var(--color-bg-subtle)]"
                      >
                        <span className="flex items-center gap-2.5 text-[var(--color-text-primary)]">
                          <BookOpen
                            className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]"
                            aria-hidden="true"
                          />
                          <span>{card.title}</span>
                        </span>
                        <span className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                          <span>{card.estimated_minutes}m</span>
                          {card.is_read && (
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-[var(--color-success-fg)]"
                              aria-label="Read"
                            />
                          )}
                        </span>
                      </Link>
                    ))}

                    {theoryTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 text-sm">
                          {task.progress_status === "completed" ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-[var(--color-success-fg)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <HelpCircle
                              className="h-4 w-4 shrink-0 text-[var(--color-info-fg)]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-[var(--color-text-primary)]">{task.title}</span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs text-[var(--color-text-secondary)]">
                            {task.xp_reward} XP
                          </span>
                          {level.unlocked ? (
                            <Link
                              href={`/tasks/${task.id}`}
                              className={buttonClassName({ size: "sm", variant: "secondary" })}
                            >
                              {task.progress_status === "completed" ? "Review" : "Quiz"}
                            </Link>
                          ) : (
                            <span className="text-xs text-[var(--color-text-secondary)]">
                              Locked
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {practicalTasks.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                    Practical · Mini Terminal
                  </span>
                  <div className="divide-y divide-[var(--color-border-subtle)] rounded-[8px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)]/60">
                    {practicalTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 text-sm">
                          {task.progress_status === "completed" ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-[var(--color-success-fg)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Terminal
                              className="h-4 w-4 shrink-0 text-[var(--color-action-brand)]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-medium text-[var(--color-primary)]">
                            {task.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="text-xs text-[var(--color-text-secondary)]">
                            {task.xp_reward} XP
                          </span>
                          {task.is_first_blood_eligible && task.first_blood_bonus_xp > 0 && (
                            <Badge variant="first-blood">+{task.first_blood_bonus_xp} FB</Badge>
                          )}
                          {level.unlocked ? (
                            <Link
                              href={`/tasks/${task.id}`}
                              className={buttonClassName({ size: "sm", variant: "primary" })}
                            >
                              {task.progress_status === "completed" ? "Review" : "Launch"}
                            </Link>
                          ) : (
                            <span className="text-xs text-[var(--color-text-secondary)]">
                              Locked
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
