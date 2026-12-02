import Link from "next/link";
import { Badge, Card, EmptyState } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listCompetitions } from "@/modules/competitions";

export const dynamic = "force-dynamic";

export default async function AdminCompetitionsPage() {
  const user = await requireAuthenticatedUser();
  const allowed =
    user.roles.includes("event_manager") ||
    user.roles.includes("training_admin") ||
    user.roles.includes("super_admin");

  if (!allowed) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        Competition management requires event_manager, training_admin, or super_admin access.
      </p>
    );
  }

  const { items } = await listCompetitions(user.userId, { limit: 30 });

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Competition Management</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Monitor scheduled, active, and completed hackathon competitions.
        </p>
      </header>

      {items.length === 0 ? (
        <EmptyState
          title="No competitions created"
          description="Use POST /api/v1/admin/competitions to schedule a competition."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map(
            (c: {
              id: string;
              slug: string;
              title: string;
              status: string;
              participant_count: number;
            }) => (
              <Card key={c.id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[var(--color-primary)]">{c.title}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {c.participant_count} participants
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={c.status === "active" ? "success" : "info"}>{c.status}</Badge>
                  <Link
                    href={`/competitions/${c.slug}`}
                    className="text-xs font-semibold text-[var(--color-action-primary)] hover:underline"
                  >
                    View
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
