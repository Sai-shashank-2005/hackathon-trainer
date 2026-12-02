import { Lock, ArrowRight } from "lucide-react";
import { Badge, Button, buttonClassName, Card, EmptyState, ProgressBar } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listDomains } from "@/modules/domains";

export const dynamic = "force-dynamic";

export default async function DomainsCataloguePage() {
  const user = await requireAuthenticatedUser();
  const { items: domains } = await listDomains(user.userId, { limit: 50 });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
          Engineering Domains
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Start with Collaborative Engineering / GitHub. Upcoming tracks preview the full hackathon
          curriculum.
        </p>
      </header>

      {domains.length === 0 ? (
        <EmptyState
          title="No domains available yet"
          description="Published engineering domains will appear here once seeded or created by an administrator."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {domains.map((domain) => {
            const isPublished = domain.status === "published";
            return (
              <Card
                key={domain.id}
                interactive={isPublished}
                className="flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={isPublished ? "success" : "neutral"}>
                      {isPublished ? "Published" : "Coming Soon"}
                    </Badge>
                    {isPublished && domain.total_tasks > 0 && (
                      <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                        {domain.completed_tasks}/{domain.total_tasks} tasks
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-[var(--color-primary)]">
                    {domain.title}
                  </h2>
                  <p className="text-sm text-[var(--color-text-secondary)]">{domain.description}</p>
                </div>

                <div className="flex flex-col gap-3">
                  {isPublished && domain.total_tasks > 0 && (
                    <ProgressBar
                      value={domain.completed_tasks}
                      max={domain.total_tasks}
                      label={`${domain.title} completion`}
                    />
                  )}

                  {isPublished ? (
                    <a
                      href={`/domains/${domain.slug}`}
                      className={buttonClassName({ variant: "primary", className: "w-full" })}
                    >
                      <span>Explore domain</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : (
                    <Button variant="secondary" disabled className="w-full">
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Coming soon</span>
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
