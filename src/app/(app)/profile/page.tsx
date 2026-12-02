import { Award, Sparkles } from "lucide-react";
import { ProfileSettingsClient } from "@/components/profile/profile-settings-client";
import { Badge, Card } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getMyXpLedger, listAchievementsForUser } from "@/modules/gamification";
import { getMeContext } from "@/modules/iam";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireAuthenticatedUser();
  const [me, ledger, achievements] = await Promise.all([
    getMeContext(user.userId),
    getMyXpLedger(user.userId, { limit: 15 }),
    listAchievementsForUser(user.userId),
  ]);

  const fallbackPrefs = me.notification_preferences ?? {
    user_id: me.profile.id,
    in_app_enabled: true,
    domain_published: true,
    task_published: true,
    submission_reviewed: true,
    achievement_unlocked: true,
    competition_updates: true,
    announcements: true,
    updated_at: new Date().toISOString(),
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)]">
          Profile, Achievements &amp; Preferences
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Signed in as <span className="font-medium">{me.profile.email}</span>.
        </p>
      </header>

      <ProfileSettingsClient initialProfile={me.profile} initialPreferences={fallbackPrefs} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[var(--color-action-primary)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--color-primary)]">Achievements</h2>
          </div>
          <div className="flex flex-col gap-2">
            {achievements.map(
              (ach: {
                id: string;
                title: string;
                description: string;
                xp_bonus: number;
                awarded_at: string | null;
              }) => (
                <div
                  key={ach.id}
                  className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--color-border-subtle)] p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-primary)]">{ach.title}</p>
                    <p className="text-xs text-[var(--color-text-secondary)]">{ach.description}</p>
                  </div>
                  <Badge variant={ach.awarded_at ? "success" : "neutral"}>
                    {ach.awarded_at ? `Unlocked (+${ach.xp_bonus} XP)` : `+${ach.xp_bonus} XP`}
                  </Badge>
                </div>
              )
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--color-primary)]">Recent XP Ledger</h2>
          </div>
          {ledger.items.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              No XP transactions recorded yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {ledger.items.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--color-primary)]">
                      {entry.task_title || entry.domain_title || entry.event_type}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {entry.event_type.replace("_", " ")}
                    </p>
                  </div>
                  <Badge variant={entry.xp_delta > 0 ? "success" : "warning"}>
                    {entry.xp_delta > 0 ? `+${entry.xp_delta}` : entry.xp_delta} XP
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
