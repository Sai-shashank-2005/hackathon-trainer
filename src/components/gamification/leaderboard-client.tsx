"use client";

import * as React from "react";
import { Flame, Trophy } from "lucide-react";
import { Badge, Button, Card, DataTable, EmptyState } from "@/components/ui";

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username: string | null;
  full_name: string | null;
  total_xp?: number;
  weekly_xp?: number;
  domain_xp?: number;
  tasks_completed: number;
  first_blood_count?: number;
}

export interface LeaderboardClientProps {
  globalEntries: LeaderboardEntry[];
  weeklyEntries: LeaderboardEntry[];
  domains: Array<{ id: string; title: string }>;
  myGlobalRank: { rank: number; total_xp: number; weekly_xp: number } | null;
  myWeeklyRank: { rank: number; total_xp: number; weekly_xp: number } | null;
}

export function LeaderboardClient({
  globalEntries,
  weeklyEntries,
  domains,
  myGlobalRank,
  myWeeklyRank,
}: LeaderboardClientProps) {
  const [tab, setTab] = React.useState<"weekly" | "global" | "domain">("weekly");
  const [selectedDomainId, setSelectedDomainId] = React.useState(domains[0]?.id ?? "");
  const [domainEntries, setDomainEntries] = React.useState<LeaderboardEntry[]>([]);
  const [loadingDomain, setLoadingDomain] = React.useState(false);

  React.useEffect(() => {
    if (tab !== "domain" || !selectedDomainId) return;
    let active = true;
    setLoadingDomain(true);
    fetch(`/api/v1/leaderboards/domains/${selectedDomainId}`)
      .then((res) => res.json())
      .then((json) => {
        if (active && json?.data?.entries) {
          setDomainEntries(json.data.entries);
        }
      })
      .finally(() => {
        if (active) setLoadingDomain(false);
      });
    return () => {
      active = false;
    };
  }, [tab, selectedDomainId]);

  const rows = tab === "weekly" ? weeklyEntries : tab === "global" ? globalEntries : domainEntries;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={tab === "weekly" ? "primary" : "secondary"}
            onClick={() => setTab("weekly")}
          >
            Weekly XP
          </Button>
          <Button
            size="sm"
            variant={tab === "global" ? "primary" : "secondary"}
            onClick={() => setTab("global")}
          >
            Global XP
          </Button>
          <Button
            size="sm"
            variant={tab === "domain" ? "primary" : "secondary"}
            onClick={() => setTab("domain")}
          >
            By Domain
          </Button>
        </div>

        {tab === "domain" && domains.length > 0 && (
          <select
            aria-label="Filter leaderboard by domain"
            value={selectedDomainId}
            onChange={(e) => setSelectedDomainId(e.target.value)}
            className="h-9 rounded-[6px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)]"
          >
            {domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {(tab === "weekly" ? myWeeklyRank : tab === "global" ? myGlobalRank : null) && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-[var(--color-bg-subtle)]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
            <Trophy className="h-4 w-4 text-[var(--color-action-primary)]" aria-hidden="true" />
            <span>
              Your Current Rank: #{tab === "weekly" ? myWeeklyRank?.rank : myGlobalRank?.rank}
            </span>
          </div>
          <Badge variant="first-blood">
            {tab === "weekly"
              ? `${myWeeklyRank?.weekly_xp ?? 0} Weekly XP`
              : `${myGlobalRank?.total_xp ?? 0} Total XP`}
          </Badge>
        </Card>
      )}

      {loadingDomain ? (
        <Card className="p-8 text-center text-sm text-[var(--color-text-secondary)]">
          Loading domain standings...
        </Card>
      ) : (
        <DataTable
          columns={[
            {
              key: "rank",
              header: "Rank",
              render: (r) => <span className="font-semibold">#{r.rank}</span>,
            },
            {
              key: "learner",
              header: "Learner",
              render: (r) => (
                <div>
                  <p className="font-medium text-[var(--color-primary)]">
                    {r.full_name || r.username || "Student"}
                  </p>
                  {r.username && (
                    <p className="text-xs font-mono text-[var(--color-text-secondary)]">
                      @{r.username}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: "xp",
              header: tab === "weekly" ? "Weekly XP" : tab === "global" ? "Total XP" : "Domain XP",
              render: (r) => (
                <Badge variant="info">
                  {tab === "weekly"
                    ? (r.weekly_xp ?? 0)
                    : tab === "global"
                      ? (r.total_xp ?? 0)
                      : (r.domain_xp ?? 0)}{" "}
                  XP
                </Badge>
              ),
            },
            {
              key: "tasks",
              header: "Completed",
              render: (r) => <span>{r.tasks_completed}</span>,
            },
            {
              key: "fb",
              header: "First Blood",
              render: (r) =>
                (r.first_blood_count ?? 0) > 0 ? (
                  <Badge variant="first-blood">
                    <Flame className="h-3 w-3" aria-hidden="true" />
                    <span>{r.first_blood_count}</span>
                  </Badge>
                ) : (
                  <span className="text-[var(--color-text-secondary)]">—</span>
                ),
            },
          ]}
          rows={rows}
          getRowKey={(r) => r.user_id}
          emptyState={
            <EmptyState
              title="No leaderboard entries yet"
              description="Complete tasks and earn XP to appear on the standings."
            />
          }
        />
      )}
    </div>
  );
}
