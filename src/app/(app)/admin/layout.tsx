import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth";
import type { AppRole } from "@/modules/iam";

export const dynamic = "force-dynamic";

const STAFF_ROLES: AppRole[] = [
  "evaluator",
  "domain_manager",
  "event_manager",
  "training_admin",
  "super_admin",
];

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requireAuthenticatedUser();
  const isStaff = user.roles.some((r) => STAFF_ROLES.includes(r));

  if (!isStaff) {
    redirect("/dashboard");
  }

  return <div className="flex flex-col gap-6">{children}</div>;
}
