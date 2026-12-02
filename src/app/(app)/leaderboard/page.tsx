import { LeaderboardClient } from "@/components/gamification/leaderboard-client";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listDomains } from "@/modules/domains";
import { getGlobalOrWeeklyLeaderboard } from "@/modules/gamification";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const user = await requireAuthenticatedUser();
  const [globalLb, weeklyLb, domainsRes] = await Promise.all([
    getGlobalOrWeeklyLeaderboard(user.userId, "global", { limit: 50 }),
    getGlobalOrWeeklyLeaderboard(user.userId, "weekly", { limit: 50 }),
    listDomains(user.userId, { status: "published", limit: 20 }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
          Leaderboard
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Track global XP, weekly sprint standings (resets Monday 00:00 IST), and domain leaders.
        </p>
      </header>

      <LeaderboardClient
        globalEntries={globalLb.entries}
        weeklyEntries={weeklyLb.entries}
        myGlobalRank={globalLb.my_rank}
        myWeeklyRank={weeklyLb.my_rank}
        domains={domainsRes.items.map((d) => ({ id: d.id, title: d.title }))}
      />
    </div>
  );
}
