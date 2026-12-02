import type { AppRole } from "@/modules/iam";

const admins: AppRole[] = ["training_admin", "super_admin"];
export const adminNavigation: Array<{ href: string; label: string; roles: AppRole[] }> = [
  {
    href: "/admin",
    label: "Overview",
    roles: ["evaluator", "domain_manager", "event_manager", ...admins],
  },
  { href: "/admin/submissions", label: "Review queue", roles: ["evaluator", ...admins] },
  { href: "/admin/students", label: "Students", roles: admins },
  { href: "/admin/domains", label: "Domains & tasks", roles: ["domain_manager", ...admins] },
  { href: "/admin/gamification", label: "Gamification", roles: admins },
  { href: "/admin/competitions", label: "Competitions", roles: ["event_manager", ...admins] },
  { href: "/admin/announcements", label: "Announcements", roles: ["event_manager", ...admins] },
  { href: "/admin/audit-logs", label: "Audit logs", roles: admins },
];
