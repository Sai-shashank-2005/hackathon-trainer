import { expect, test } from "@playwright/test";

test.describe("P2 Authentication & Protected Routes E2E", () => {
  test("redirects unauthenticated visitors from protected routes to /login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
    await expect(page.getByRole("heading", { name: "Sign in to DEVQUEST" })).toBeVisible();
  });

  test("renders auth pages cleanly and supports registration, profile update, and logout", async ({
    page,
  }) => {
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const email = `e2e-${uniqueSuffix}@test.dev`;

    // 1. Register new student
    await page.goto("/register");
    await page.getByLabel("Full name").fill("E2E Student");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("E2EPassword123!");
    await page.getByLabel("Confirm password").fill("E2EPassword123!");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: /Welcome, E2E Student/ })).toBeVisible();

    // 2. Navigate to /profile and update profile + notification preferences
    await page.getByRole("link", { name: "Profile & Preferences" }).click();
    await expect(page).toHaveURL(/\/profile/);

    await page.getByLabel("Username").fill(`e2e_${uniqueSuffix.slice(0, 12)}`);
    await page.getByLabel("GitHub handle").fill("e2e-octocat");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile saved")).toBeVisible();

    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect(page.getByText("Preferences updated")).toBeVisible();

    // 3. Sign out and verify protected route redirects back to /login
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login\?next=%2Fprofile/);
  });

  test("renders /forgot-password, /invite, and /account-status states cleanly", async ({
    page,
  }) => {
    await page.goto("/forgot-password");
    await expect(
      page.getByText("Contact your training administrator.", { exact: false })
    ).toBeVisible();

    await page.goto("/invite");
    await expect(page.getByText("Your invitation is ready")).toBeVisible();

    await page.goto("/account-status?status=suspended");
    await expect(page.getByText("Your account is currently suspended")).toBeVisible();
  });
});
