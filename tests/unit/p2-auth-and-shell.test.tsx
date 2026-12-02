import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthConfig } from "@/lib/auth/env";
import type { Profile } from "@/modules/iam";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("P2 Browser Guards & AppShell", () => {
  it("prevents server auth configuration access inside browser environments", () => {
    expect(() => getAuthConfig()).toThrowError(/SECURITY VIOLATION/);
  });

  const baseProfile: Profile = {
    id: "00000000-0000-0000-0000-000000000001",
    email: "learner@devquest.edu",
    username: "ada_l",
    full_name: "Ada Lovelace",
    avatar_url: null,
    github_handle: "adalovelace",
    bio: null,
    status: "active",
    onboarding_completed_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  it("hides staff capability panel for student-only users", () => {
    render(
      <AppShell profile={baseProfile} roles={["student"]}>
        <div>Workspace body</div>
      </AppShell>
    );
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Profile & Preferences" })).toBeInTheDocument();
    expect(screen.queryByText("Staff Access Enabled")).not.toBeInTheDocument();
  });

  it("shows staff capability panel for elevated roles", () => {
    render(
      <AppShell profile={baseProfile} roles={["student", "domain_manager", "training_admin"]}>
        <div>Admin body</div>
      </AppShell>
    );
    expect(screen.getByText("Staff Access Enabled")).toBeInTheDocument();
    expect(screen.getAllByText("Domain Manager").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Training Admin").length).toBeGreaterThan(0);
  });
});
