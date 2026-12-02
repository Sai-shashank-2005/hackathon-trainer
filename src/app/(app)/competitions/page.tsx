import Link from "next/link";
import { Calendar, Users } from "lucide-react";
import { Badge, buttonClassName, Card, EmptyState } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listCompetitions } from "@/modules/competitions";

export const dynamic = "force-dynamic";

export default async function CompetitionsPage() {
  const user = await requireAuthenticatedUser();
  const { items } = await listCompetitions(user.userId, { limit: 30 });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
          Competitions
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Join timed hackathon sprints, complete competition-linked tasks, and climb live standings.
        </p>
      </header>

      {items.length === 0 ? (
        <EmptyState
          title="No competitions scheduled"
          description="Upcoming training competitions and hackathons will appear here once published."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {items.map(
            (c: {
              id: string;
              slug: string;
              title: string;
              description: string | null;
              status: string;
              starts_at: string;
              ends_at: string;
              participant_count: number;
              is_joined: boolean;
            }) => (
              <Card key={c.id} interactive className="flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={c.status === "active" ? "success" : "info"}>{c.status}</Badge>
                    {c.is_joined && <Badge variant="first-blood">Enrolled</Badge>}
                  </div>
                  <h2 className="text-lg font-semibold text-[var(--color-primary)]">{c.title}</h2>
                  {c.description && (
                    <p className="text-sm text-[var(--color-text-secondary)]">{c.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {new Date(c.starts_at).toLocaleDateString()} –{" "}
                    {new Date(c.ends_at).toLocaleDateString()}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {c.participant_count} participants
                  </span>
                  <Link
                    href={`/competitions/${c.slug}`}
                    className={buttonClassName({ size: "sm", variant: "primary" })}
                  >
                    View competition
                  </Link>
                </div>
              </Card>
            )
          )}
        </div>
      )}
    </div>
  );
}
