"use client";

import { adminNavigation } from "./workspace-navigation";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  Compass,
  Flag,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Trophy,
  UserCheck,
  UserCog,
  X,
} from "lucide-react";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Badge, Button } from "@/components/ui";
import { authClient } from "@/lib/auth/client";
import type { AppRole, Profile } from "@/modules/iam";

export interface AppShellProps {
  profile: Profile;
  roles: AppRole[];
  children: React.ReactNode;
}

const ROLE_LABELS: Record<AppRole, string> = {
  student: "Student",
  evaluator: "Evaluator",
  domain_manager: "Domain Manager",
  event_manager: "Event Manager",
  training_admin: "Training Admin",
  super_admin: "Super Admin",
};

const STAFF_ROLES: AppRole[] = [
  "evaluator",
  "domain_manager",
  "event_manager",
  "training_admin",
  "super_admin",
];

/**
 * Role-aware authenticated application shell with desktop sidebar and mobile navigation.
 */
export function AppShell({ profile, roles, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const inAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  React.useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const staffRoles = roles.filter((r) => STAFF_ROLES.includes(r));
  const displayName = profile.full_name || profile.username || profile.email;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login?signed_out=1");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const learnerNavItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/onboarding", label: "Orientation", icon: Compass },
    { href: "/domains", label: "Domains", icon: BookOpen },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
    { href: "/competitions", label: "Competitions", icon: Flag },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/profile", label: "Profile & Preferences", icon: UserCog },
  ];

  const navItems = inAdmin
    ? adminNavigation
        .filter((item) => item.roles.some((role) => roles.includes(role)))
        .map((item) => ({ ...item, icon: Shield }))
    : learnerNavItems;
  const pageLabel =
    navItems.find((item) => item.href === pathname)?.label ||
    (inAdmin ? "Admin workspace" : "Learning workspace");
  const navigationContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between px-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--color-primary)]"
            onClick={() => setMobileOpen(false)}
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--color-action-primary)] text-sm font-bold text-white">
              DQ
            </span>
            <span>DEVQUEST</span>
          </Link>
          <NotificationBell />
        </div>

        <nav aria-label="Primary navigation" className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2.5 rounded-[8px] px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--color-action-primary)] text-white"
                    : "text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {staffRoles.length > 0 && (
          <section
            aria-label="Staff role capabilities"
            className="rounded-[10px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3"
          >
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)]">
              <Shield
                className="h-3.5 w-3.5 text-[var(--color-action-primary)]"
                aria-hidden="true"
              />
              <span>Staff Access Enabled</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {staffRoles.map((role) => (
                <Badge key={role} variant="info">
                  {ROLE_LABELS[role]}
                </Badge>
              ))}
            </div>
            <Link
              href={inAdmin ? "/dashboard" : "/admin"}
              onClick={() => setMobileOpen(false)}
              className="mt-3 inline-flex w-full items-center justify-center rounded-[6px] bg-[var(--color-action-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-action-hover)]"
            >
              {inAdmin ? "Open learning workspace" : "Open Admin Control Center"}
            </Link>
          </section>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-[var(--color-border-subtle)] pt-4">
        <div className="flex flex-col gap-1 px-1">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-primary)]">
            <UserCheck
              className="h-4 w-4 shrink-0 text-[var(--color-success-fg)]"
              aria-hidden="true"
            />
            <span className="truncate">{displayName}</span>
          </div>
          <p className="truncate text-xs text-[var(--color-text-secondary)]">{profile.email}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {roles.map((role) => (
              <Badge key={role} variant={role === "student" ? "neutral" : "first-blood"}>
                {ROLE_LABELS[role]}
              </Badge>
            ))}
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={signingOut}
          onClick={handleSignOut}
          className="w-full justify-start"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)] lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="hidden lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto border-r border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5 lg:block">
        {navigationContent}
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="hidden items-center justify-between gap-4 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/90 px-8 py-4 backdrop-blur lg:flex">
          <p className="text-sm">
            <span className="text-[var(--color-text-secondary)]">
              {inAdmin ? "Administration" : "Your learning"}
            </span>
            <span aria-hidden="true" className="mx-3 text-[var(--color-border-subtle)]">
              /
            </span>
            <span className="font-semibold">{pageLabel}</span>
          </p>
          <Link
            href={inAdmin ? "/dashboard" : "/domains"}
            className="text-sm font-semibold text-[var(--color-action-primary)] hover:underline"
          >
            {inAdmin ? "View as learner" : "Explore domains"}
          </Link>
        </header>
        <header className="flex items-center justify-between border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-4 py-3 lg:hidden">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 font-bold text-[var(--color-primary)]"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--color-action-primary)] text-xs font-bold text-white">
              DQ
            </span>
            <span>DEVQUEST</span>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </header>

        {mobileOpen && (
          <div
            id="mobile-navigation"
            className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4 lg:hidden"
          >
            {navigationContent}
          </div>
        )}

        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
