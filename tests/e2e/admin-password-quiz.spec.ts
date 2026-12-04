import { test, expect } from "@playwright/test";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";

test("admin manages a student password and student earns quiz XP on desktop and mobile", async ({
  page,
}) => {
  test.skip(
    !process.env.MIGRATOR_DATABASE_URL,
    "Local database operator connection required for staff fixture."
  );
  test.setTimeout(60000);
  page.on("pageerror", (error) => console.error("Browser error:", error.message));
  const suffix = randomUUID().slice(0, 8);
  const adminEmail = `ui-admin-${suffix}@test.dev`;
  const studentEmail = `ui-student-${suffix}@test.dev`;
  const adminPassword = `Admin-${randomUUID()}`;
  const studentPassword = `Student-${randomUUID()}`;
  const pool = new Pool({ connectionString: process.env.MIGRATOR_DATABASE_URL, max: 1 });
  try {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("UI Test Administrator");
    await page.getByLabel("Email address").fill(adminEmail);
    await page.getByLabel("Password", { exact: true }).fill(adminPassword);
    await page.getByLabel("Confirm password").fill(adminPassword);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await pool.query(
      "INSERT INTO public.user_roles(user_id,role) SELECT id,'training_admin' FROM public.profiles WHERE email=$1",
      [adminEmail]
    );
    await page.goto("/admin/students");
    await page.getByLabel("Full name", { exact: true }).fill("UI Test Student");
    await page.getByLabel("Email", { exact: true }).fill(studentEmail);
    await page.getByRole("button", { name: "Provision student" }).click();
    await expect(page.getByText("Student provisioned")).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: studentEmail });
    await row.getByRole("button", { name: "Set password" }).click();
    await page.getByLabel("New password", { exact: true }).fill(studentPassword);
    await page.getByLabel("Confirm password", { exact: true }).fill(studentPassword);
    await page
      .getByLabel("Reason for change (recorded in audit log)")
      .fill("Initial student onboarding");
    await page.getByRole("button", { name: "Save password and sign out sessions" }).click();
    await expect(page.getByText("Password updated")).toBeVisible();
    await page.screenshot({ path: "test-results/admin-workspace.png", fullPage: true });
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Email address").fill(studentEmail);
    await page.getByLabel("Password", { exact: true }).fill(studentPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    const quiz = await pool.query(
      "SELECT t.id FROM public.tasks t JOIN public.levels l ON l.id=t.level_id JOIN public.domains d ON d.id=l.domain_id WHERE d.slug='github' AND l.level_number=1 AND t.slug='knowledge-check'"
    );
    await page.goto(`/tasks/${quiz.rows[0].id}`);
    await page.getByLabel("All unrelated work", { exact: true }).check();
    await page.getByLabel("Production credentials", { exact: true }).check();
    await page.getByRole("button", { name: /Submit/ }).click();
    await expect(page.getByText("Keep practicing")).toBeVisible();
    await page.getByLabel("One coherent change", { exact: true }).check();
    await page.getByLabel("Placeholder variable names and values", { exact: true }).check();
    await page.getByRole("button", { name: /Submit/ }).click();
    await expect(page.getByText("Submission approved!")).toBeVisible();
    await page.goto("/dashboard");
    await page.screenshot({ path: "test-results/student-workspace.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).last()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await page.screenshot({ path: "test-results/student-mobile.png", fullPage: true });
  } finally {
    // Retain the demo student for visual review; remove elevated fixture access.
    await pool.query(
      "DELETE FROM public.user_roles WHERE user_id IN (SELECT id FROM public.profiles WHERE email=$1) AND role='training_admin'",
      [adminEmail]
    );
    await pool.end();
  }
});
