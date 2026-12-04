import { AdminDomainsClient } from "@/components/admin/domains-client";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listAdminCurriculum } from "@/modules/admin";

export const dynamic = "force-dynamic";

export default async function AdminDomainsPage() {
  const user = await requireAuthenticatedUser();
  const isFullAdmin = user.roles.includes("training_admin") || user.roles.includes("super_admin");
  const allowed = isFullAdmin || user.roles.includes("domain_manager");

  if (!allowed) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        Curriculum authoring requires domain_manager, training_admin, or super_admin access.
      </p>
    );
  }

  const { domains, assignableManagers } = await listAdminCurriculum(user);

  return (
    <AdminDomainsClient
      initialDomains={domains}
      assignableManagers={assignableManagers}
      isFullAdmin={isFullAdmin}
    />
  );
}
