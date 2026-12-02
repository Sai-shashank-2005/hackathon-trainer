import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listDomains } from "@/modules/domains";

export const dynamic = "force-dynamic";

export default async function AdminDomainsPage() {
  const user = await requireAuthenticatedUser();
  const { items } = await listDomains(user.userId, { limit: 50, includeOnboarding: true });

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Domains &amp; Curriculum</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Inspect domain visibility, levels, and jump into student-facing previews or API authoring.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map((d) => (
          <Card key={d.id} className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-[var(--color-primary)]">{d.title}</p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Slug: <span className="font-mono">{d.slug}</span> · {d.total_tasks} published tasks
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={d.status === "published" ? "success" : "neutral"}>{d.status}</Badge>
              {d.status === "published" && (
                <Link
                  href={`/domains/${d.slug}`}
                  className="text-xs font-semibold text-[var(--color-action-primary)] hover:underline"
                >
                  Open
                </Link>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
