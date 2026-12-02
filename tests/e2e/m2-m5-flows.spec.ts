import { expect, test } from "@playwright/test";

test.describe("M2–M5 Learning, Gamification, Competitions, Notifications & Admin Guard E2E", () => {
  test("authenticated student explores curriculum, leaderboard, competitions, notifications, and is blocked from /admin", async ({
    page,
  }) => {
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const email = `e2e-flow-${uniqueSuffix}@test.dev`;

    await page.goto("/register");
    await page.getByLabel("Full name").fill("E2E Explorer");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("E2EPassword123!");
    await page.getByLabel("Confirm password").fill("E2EPassword123!");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/onboarding");
    await expect(
      page.getByRole("heading", { name: "Welcome to DEVQUEST Orientation" })
    ).toBeVisible();

    await page.goto("/domains");
    await expect(page.getByRole("heading", { name: "Engineering Domains" })).toBeVisible();
    await expect(page.getByText("Collaborative Engineering / GitHub").first()).toBeVisible();
    await page.getByRole("link", { name: "Explore domain", exact: true }).first().click();
    await expect(page).toHaveURL(/\/domains\/github/);
    await expect(
      page.getByRole("heading", { name: "Collaborative Engineering / GitHub" })
    ).toBeVisible();

    await page.goto("/leaderboard");
    await expect(page.getByRole("heading", { name: "Leaderboard", exact: true })).toBeVisible();

    await page.goto("/competitions");
    await expect(page.getByRole("heading", { name: "Competitions", exact: true })).toBeVisible();

    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeVisible();

    // Regular students are redirected away from staff-only /admin routes
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
