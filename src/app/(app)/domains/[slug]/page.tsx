import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, CheckCircle2, Lock, Terminal } from "lucide-react";
import { Badge, Button, buttonClassName, Card } from "@/components/ui";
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
          className="text-sm font-medium text-[var(--color-action-primary)] hover:underline"
        >
          Back to Domains
        </Link>
        <Card className="flex flex-col gap-4">
          <Badge variant="neutral" className="w-fit">
            Coming Soon
          </Badge>
          <h1 className="text-2xl font-bold text-[var(--color-primary)]">{domain.title}</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{domain.description}</p>
          <p className="text-sm text-[var(--color-text-secondary)]">
            This domain is not published yet. Check back soon or continue with published tracks.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <Link
            href="/domains"
            className="text-sm font-medium text-[var(--color-action-primary)] hover:underline"
          >
            Back to Domains
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
            {domain.title}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{domain.description}</p>
        </div>
        <Badge variant="first-blood" className="text-sm px-3 py-1">
          {domain_xp} Domain XP
        </Badge>
      </div>

      <div className="flex flex-col gap-5">
        {levels.map((level) => (
          <Card key={level.id} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <Badge variant={level.unlocked ? "success" : "warning"}>
                    Level {level.level_number}
                  </Badge>
                  {!level.unlocked && (
                    <Badge variant="neutral">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      <span>Locked</span>
                    </Badge>
                  )}
                </div>
                <h2 className="text-lg font-semibold text-[var(--color-primary)]">{level.title}</h2>
                {level.description && (
                  <p className="text-sm text-[var(--color-text-secondary)]">{level.description}</p>
                )}
              </div>
            </div>

            {!level.unlocked && level.unlock_reason && (
              <div className="rounded-[8px] border border-[var(--color-warning-fg)]/30 bg-[var(--color-warning-bg)] px-4 py-2.5 text-xs font-medium text-[var(--color-warning-fg)]">
                {level.unlock_reason}
              </div>
            )}

            {level.cards.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                  Content Cards
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {level.cards.map((card) => (
                    <Link
                      key={card.id}
                      href={`/domains/${domain.slug}/cards/${card.slug}`}
                      className="flex flex-col justify-between gap-2 rounded-[8px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3 hover:border-[var(--color-primary)]"
                    >
                      <div className="flex items-start gap-2">
                        <BookOpen
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium text-[var(--color-primary)]">
                          {card.title}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                        <span>{card.estimated_minutes} min</span>
                        {card.is_read && <Badge variant="success">Read</Badge>}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {level.tasks.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                  Practical Tasks
                </h3>
                <div className="flex flex-col gap-2">
                  {level.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--color-border-subtle)] p-3"
                    >
                      <div className="flex items-start gap-2.5">
                        {task.progress_status === "completed" ? (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success-fg)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Terminal
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]"
                            aria-hidden="true"
                          />
                        )}
                        <div className="flex flex-col gap-0.5">
                          <span className="text-sm font-semibold text-[var(--color-primary)]">
                            {task.title}
                          </span>
                          {task.summary && (
                            <span className="text-xs text-[var(--color-text-secondary)]">
                              {task.summary}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">{task.xp_reward} XP</Badge>
                        {task.is_first_blood_eligible && task.first_blood_bonus_xp > 0 && (
                          <Badge variant="first-blood">+{task.first_blood_bonus_xp} FB</Badge>
                        )}
                        {level.unlocked ? (
                          <Link
                            href={`/tasks/${task.id}`}
                            className={buttonClassName({ size: "sm", variant: "primary" })}
                          >
                            {task.progress_status === "completed" ? "Review" : "Open task"}
                          </Link>
                        ) : (
                          <Button size="sm" variant="secondary" disabled>
                            Locked
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
