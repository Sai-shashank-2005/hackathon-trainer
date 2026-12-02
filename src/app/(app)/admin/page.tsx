import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getAdminAnalyticsOverview } from "@/modules/admin";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const user = await requireAuthenticatedUser();
  const isFullAdmin = user.roles.includes("training_admin") || user.roles.includes("super_admin");

  if (!isFullAdmin) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Staff Workspace</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Use the navigation tabs above to open your assigned Review Queue, Domain Authoring, or
          Competition operations.
        </p>
      </div>
    );
  }

  const overview = await getAdminAnalyticsOverview(user, 7);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Admin Control Center"
        description="Support your learners, keep reviews moving, and follow your cohort’s progress."
        action={<Badge variant="info">Last 7 days</Badge>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-[var(--color-text-secondary)]">Active / Total Students</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-primary)]">
            {overview.kpis.active_students} / {overview.kpis.total_students}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--color-text-secondary)]">Pending Review Queue</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-action-primary)]">
            {overview.kpis.pending_submissions}
          </p>
          <Link href="/admin/submissions" className="text-xs font-semibold hover:underline">
            Open queue
          </Link>
        </Card>
        <Card>
          <p className="text-xs text-[var(--color-text-secondary)]">XP Awarded (7d)</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-primary)]">
            {overview.kpis.window_xp_awarded}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--color-text-secondary)]">Active Competitions</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-primary)]">
            {overview.kpis.active_competitions}
          </p>
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-[var(--color-primary)]">Domain Engagement</h2>
        <div className="flex flex-col gap-2">
          {overview.domain_activity.map(
            (d: {
              domain_id: string;
              title: string;
              tasks_completed: number;
              total_xp: number;
            }) => (
              <div
                key={d.domain_id}
                className="flex items-center justify-between rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
              >
                <span className="font-medium text-[var(--color-primary)]">{d.title}</span>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{d.tasks_completed} completions</Badge>
                  <Badge variant="info">{d.total_xp} XP</Badge>
                </div>
              </div>
            )
          )}
        </div>
      </Card>
    </div>
  );
}
