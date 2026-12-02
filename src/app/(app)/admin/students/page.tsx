import { AdminStudentsClient } from "@/components/admin/students-client";
import { requireAuthenticatedUser } from "@/lib/auth";
import { listAdminStudents } from "@/modules/students";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const user = await requireAuthenticatedUser();
  const isFullAdmin = user.roles.includes("training_admin") || user.roles.includes("super_admin");

  if (!isFullAdmin) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        Student management requires training_admin or super_admin access.
      </p>
    );
  }

  const res = await listAdminStudents(user, { limit: 50 });

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-primary)]">Student Management</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Invite individuals, bulk import cohorts via CSV, and manage account status.
        </p>
      </header>
      <AdminStudentsClient initialStudents={res.items as never} />
    </div>
  );
}
