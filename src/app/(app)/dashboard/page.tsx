import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { Flame, Sparkles, Target, Trophy } from "lucide-react";
import { Badge, Card, ProgressBar } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getGlobalOrWeeklyLeaderboard } from "@/modules/gamification";
import { getMeContext } from "@/modules/iam";
import { getMyProgressSummary } from "@/modules/progress";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireAuthenticatedUser();
  const [me, progress, weeklyLb] = await Promise.all([
    getMeContext(user.userId),
    getMyProgressSummary(user.userId),
    getGlobalOrWeeklyLeaderboard(user.userId, "weekly", { limit: 5 }),
  ]);

  const stats = (me.stats ?? {}) as {
    total_xp?: number;
    weekly_xp?: number;
    tasks_completed?: number;
    first_blood_count?: number;
    current_streak_days?: number;
  };
  const needsOnboarding = !me.profile.onboarding_completed_at;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Welcome, ${me.profile.full_name || me.profile.email}`}
        description="Build practical skills, get feedback, and turn your next idea into a working project."
        action={
          <Link
            className="rounded-lg bg-[var(--color-action-primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--color-action-hover)]"
            href={needsOnboarding ? "/onboarding" : "/domains"}
          >
            {needsOnboarding ? "Start orientation" : "Continue learning"}
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">Total XP</span>
          <span className="flex items-center gap-1.5 text-2xl font-bold text-[var(--color-primary)]">
            <Sparkles className="h-5 w-5 text-[var(--color-action-primary)]" aria-hidden="true" />
            {stats.total_xp ?? 0}
          </span>
        </Card>
        <Card className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">Weekly XP</span>
          <span className="flex items-center gap-1.5 text-2xl font-bold text-[var(--color-primary)]">
            <Trophy className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
            {stats.weekly_xp ?? 0}
          </span>
        </Card>
        <Card className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            Tasks Completed
          </span>
          <span className="flex items-center gap-1.5 text-2xl font-bold text-[var(--color-primary)]">
            <Target className="h-5 w-5 text-[var(--color-success-fg)]" aria-hidden="true" />
            {stats.tasks_completed ?? 0}
          </span>
        </Card>
        <Card className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            First Bloods
          </span>
          <span className="flex items-center gap-1.5 text-2xl font-bold text-[var(--color-primary)]">
            <Flame className="h-5 w-5 text-[var(--color-action-primary)]" aria-hidden="true" />
            {stats.first_blood_count ?? 0}
          </span>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="flex flex-col gap-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[var(--color-primary)]">Domain Progress</h2>
            <Link
              href="/domains"
              className="text-xs font-semibold text-[var(--color-action-primary)] hover:underline"
            >
              View all domains
            </Link>
          </div>
          {progress.domains.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">No published domains yet.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {progress.domains.map((dom) => (
                <Link
                  key={dom.domain_id}
                  href={`/domains/${dom.slug}`}
                  className="flex flex-col gap-2 rounded-[8px] border border-[var(--color-border-subtle)] p-3 hover:bg-[var(--color-bg-canvas)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--color-primary)]">
                      {dom.title}
                    </span>
                    <Badge variant="neutral">
                      {dom.completed_tasks}/{dom.total_tasks} tasks
                    </Badge>
                  </div>
                  <ProgressBar
                    value={dom.completed_tasks}
                    max={Math.max(dom.total_tasks, 1)}
                    label={dom.title}
                  />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[var(--color-primary)]">Weekly Standings</h2>
            <Link
              href="/leaderboard"
              className="text-xs font-semibold text-[var(--color-action-primary)] hover:underline"
            >
              Full leaderboard
            </Link>
          </div>
          {weeklyLb.entries.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              Complete a task to claim the top spot this week.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {weeklyLb.entries.map(
                (entry: {
                  rank: number;
                  user_id: string;
                  full_name: string | null;
                  username: string | null;
                  weekly_xp: number;
                }) => (
                  <li
                    key={entry.user_id}
                    className="flex items-center justify-between rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
                  >
                    <span className="font-medium text-[var(--color-primary)]">
                      #{entry.rank} {entry.full_name || entry.username || "Student"}
                    </span>
                    <Badge variant="info">{entry.weekly_xp} XP</Badge>
                  </li>
                )
              )}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
