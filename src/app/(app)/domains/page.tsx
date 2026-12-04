import { ArrowRight, Lock, Terminal } from "lucide-react";
import { Badge, buttonClassName, Card, EmptyState, ProgressBar } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listDomains } from "@/modules/domains";

export const dynamic = "force-dynamic";

export default async function DomainsCataloguePage() {
  const user = await requireAuthenticatedUser();
  const { items: domains } = await listDomains(user.userId, { limit: 50 });

  const activeDomains = domains.filter((d) => d.status === "published");
  const lockedDomains = domains.filter((d) => d.status !== "published");

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
          Engineering Domains
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Start with Collaboration. Remaining tracks are locked until released.
        </p>
      </header>

      {domains.length === 0 ? (
        <EmptyState
          title="No domains available yet"
          description="Published engineering domains will appear here once seeded or created by an administrator."
        />
      ) : (
        <div className="flex flex-col gap-8">
          {activeDomains.map((domain) => (
            <Card
              key={domain.id}
              interactive
              className="flex flex-col gap-5 border-[var(--color-action-brand)]/35 p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="success">
                      <Terminal className="h-3 w-3" aria-hidden="true" />
                      <span>Active Track</span>
                    </Badge>
                    {domain.total_tasks > 0 && (
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        {domain.completed_tasks}/{domain.total_tasks} tasks completed
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-semibold text-[var(--color-primary)]">
                    {domain.title}
                  </h2>
                  <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
                    {domain.description}
                  </p>
                </div>

                <a
                  href={`/domains/${domain.slug}`}
                  className={buttonClassName({ variant: "primary" })}
                >
                  <span>Explore domain</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>

              {domain.total_tasks > 0 && (
                <ProgressBar
                  value={domain.completed_tasks}
                  max={domain.total_tasks}
                  label={`${domain.title} progress`}
                />
              )}
            </Card>
          ))}

          {lockedDomains.length > 0 && (
            <section className="flex flex-col gap-3" aria-label="Locked domains">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Locked Tracks
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {lockedDomains.map((domain) => (
                  <div
                    key={domain.id}
                    className="flex flex-col justify-between gap-3 rounded-[10px] border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/50 p-4 opacity-70"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[var(--color-primary)]">
                          {domain.title}
                        </span>
                        <Lock
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-secondary)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                        {domain.description}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      Locked
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
