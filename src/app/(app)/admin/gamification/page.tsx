import { Badge, Card, EmptyState } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { auditAllXpLedger, listAchievementsForUser } from "@/modules/gamification";

export const dynamic = "force-dynamic";

export default async function AdminGamificationPage() {
  const user = await requireAuthenticatedUser();
  const allowed = user.roles.includes("training_admin") || user.roles.includes("super_admin");

  if (!allowed) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        Gamification administration requires training_admin or super_admin access.
      </p>
    );
  }

  const [ledger, achievements] = await Promise.all([
    auditAllXpLedger(user, { limit: 30 }),
    listAchievementsForUser(user.userId),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">
          Gamification &amp; XP Ledger Audit
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Inspect immutable XP transactions and active achievement definitions.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-[var(--color-primary)]">
            Active Achievements
          </h2>
          {achievements.map(
            (a: { id: string; title: string; xp_bonus: number; rule_type: string }) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium text-[var(--color-primary)]">{a.title}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">{a.rule_type}</p>
                </div>
                <Badge variant="first-blood">+{a.xp_bonus} XP</Badge>
              </div>
            )
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-[var(--color-primary)]">
            Recent XP Ledger Transactions
          </h2>
          {ledger.items.length === 0 ? (
            <EmptyState title="No XP entries yet" description="Approved submissions appear here." />
          ) : (
            ledger.items.map(
              (row: {
                id: string;
                student_name: string | null;
                event_type: string;
                xp_delta: number;
              }) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-[var(--color-primary)]">
                      {row.student_name || "Learner"}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">{row.event_type}</p>
                  </div>
                  <Badge variant={row.xp_delta > 0 ? "success" : "warning"}>
                    {row.xp_delta > 0 ? `+${row.xp_delta}` : row.xp_delta} XP
                  </Badge>
                </div>
              )
            )
          )}
        </Card>
      </div>
    </div>
  );
}
