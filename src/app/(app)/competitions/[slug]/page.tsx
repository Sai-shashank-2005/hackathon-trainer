import Link from "next/link";
import { notFound } from "next/navigation";
import { JoinCompetitionButton } from "@/components/competitions/join-competition-button";
import { Badge, Card } from "@/components/ui";
import { AppError } from "@/lib/api/errors";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getCompetitionBySlug } from "@/modules/competitions";

export const dynamic = "force-dynamic";

export default async function CompetitionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await requireAuthenticatedUser();

  let data;
  try {
    data = await getCompetitionBySlug(user.userId, slug);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
    throw err;
  }

  const { competition, tasks, standings } = data;
  const canJoin = competition.status === "scheduled" || competition.status === "active";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <Link
            href="/competitions"
            className="text-sm font-medium text-[var(--color-action-primary)] hover:underline"
          >
            Back to Competitions
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant={competition.status === "active" ? "success" : "info"}>
              {competition.status}
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)]">
            {competition.title}
          </h1>
          {competition.description && (
            <p className="text-sm text-[var(--color-text-secondary)]">{competition.description}</p>
          )}
        </div>

        <JoinCompetitionButton
          competitionId={competition.id}
          initialJoined={competition.is_joined}
          canJoin={canJoin}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="flex flex-col gap-4 lg:col-span-7">
          <h2 className="text-lg font-semibold text-[var(--color-primary)]">Competition Tasks</h2>
          <div className="flex flex-col gap-2">
            {tasks.map(
              (t: {
                task_id: string;
                title: string;
                xp_reward: number;
                points_multiplier: string;
              }) => (
                <Link
                  key={t.task_id}
                  href={`/tasks/${t.task_id}`}
                  className="flex items-center justify-between rounded-[8px] border border-[var(--color-border-subtle)] p-3 hover:bg-[var(--color-bg-canvas)]"
                >
                  <span className="text-sm font-medium text-[var(--color-primary)]">{t.title}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">{t.xp_reward} XP</Badge>
                    <Badge variant="first-blood">×{t.points_multiplier}</Badge>
                  </div>
                </Link>
              )
            )}
          </div>
          {competition.rules_md && (
            <div className="border-t border-[var(--color-border-subtle)] pt-3">
              <h3 className="mb-1 text-sm font-semibold text-[var(--color-primary)]">Rules</h3>
              <p className="whitespace-pre-wrap text-sm text-[var(--color-text-secondary)]">
                {competition.rules_md}
              </p>
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-4 lg:col-span-5">
          <h2 className="text-lg font-semibold text-[var(--color-primary)]">Live Standings</h2>
          {standings.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              No participants enrolled yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {standings.map(
                (s: {
                  rank: number;
                  user_id: string;
                  full_name: string | null;
                  username: string | null;
                  score: number;
                }) => (
                  <li
                    key={s.user_id}
                    className="flex items-center justify-between rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
                  >
                    <span className="font-medium text-[var(--color-primary)]">
                      #{s.rank} {s.full_name || s.username || "Student"}
                    </span>
                    <Badge variant="info">{s.score} pts</Badge>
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
