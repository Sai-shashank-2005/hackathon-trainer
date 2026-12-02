import { Badge, Card, EmptyState } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listAuditLogs } from "@/modules/admin";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const user = await requireAuthenticatedUser();
  const isFullAdmin = user.roles.includes("training_admin") || user.roles.includes("super_admin");

  if (!isFullAdmin) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        Audit log inspection requires training_admin or super_admin access.
      </p>
    );
  }

  const logs = await listAuditLogs(user, { limit: 50 });

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Immutable Audit Logs</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Append-only record of privileged role, account, curriculum, and XP mutations.
        </p>
      </header>

      {logs.items.length === 0 ? (
        <EmptyState title="No audit events yet" description="Privileged mutations appear here." />
      ) : (
        <div className="flex flex-col gap-2">
          {logs.items.map(
            (log: {
              id?: string;
              action?: string;
              entity_type?: string;
              actor_role?: string;
              created_at: string;
            }) => (
              <Card key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--color-primary)]">{log.action}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Entity: {log.entity_type} · Role: {log.actor_role}
                  </p>
                </div>
                <Badge variant="neutral">{new Date(log.created_at).toLocaleString()}</Badge>
              </Card>
            )
          )}
        </div>
      )}
    </div>
  );
}
