import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("training_admin authors a domain, level, content card, task, and steps in Curriculum Studio", async ({
  page,
}) => {
  test.skip(
    !process.env.MIGRATOR_DATABASE_URL,
    "Local database operator connection required for staff fixture."
  );
  test.setTimeout(60_000);

  const suffix = randomUUID().slice(0, 8);
  const adminEmail = `curriculum-admin-${suffix}@test.dev`;
  const adminPassword = `Admin-${randomUUID()}`;
  const domainSlug = `e2e-track-${suffix}`;
  const domainTitle = `E2E Track ${suffix}`;

  const pool = new Pool({ connectionString: process.env.MIGRATOR_DATABASE_URL, max: 1 });
  try {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Curriculum Admin");
    await page.getByLabel("Email address").fill(adminEmail);
    await page.getByLabel("Password", { exact: true }).fill(adminPassword);
    await page.getByLabel("Confirm password").fill(adminPassword);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await pool.query(
      "INSERT INTO public.user_roles (user_id, role) SELECT id, 'training_admin' FROM public.profiles WHERE email = $1",
      [adminEmail]
    );

    await page.goto("/admin/domains");
    await expect(page.getByRole("heading", { name: "Curriculum & Domain Studio" })).toBeVisible();

    await page.getByRole("button", { name: "+ New domain" }).click();
    const createDialog = page.getByRole("dialog", { name: "Create Curriculum Domain" });
    await createDialog.getByLabel("Domain title").fill(domainTitle);
    await createDialog.getByLabel("Slug").fill(domainSlug);
    await createDialog.getByRole("button", { name: "Create domain" }).click();
    await expect(page.getByText("Domain created")).toBeVisible();

    await page.getByRole("button", { name: "+ Add level" }).click();
    const levelDialog = page.getByRole("dialog");
    await levelDialog.getByLabel("Level title").fill("Foundations");
    await levelDialog.getByRole("button", { name: "Create level" }).click();
    await expect(page.getByText("Level created")).toBeVisible();

    await page.getByRole("button", { name: "+ Card" }).click();
    const cardDialog = page.getByRole("dialog", { name: "Create Content Card" });
    await cardDialog.getByLabel("Card title").fill("Core Architecture");
    await cardDialog.getByLabel("Slug").fill("core-arch");
    await cardDialog
      .getByLabel("Content (Markdown / MDX)")
      .fill("# Core Architecture\nLesson body.");
    await cardDialog.getByRole("button", { name: "Create card" }).click();
    await expect(page.getByText("Content card created")).toBeVisible();

    await page.getByRole("button", { name: "+ Task" }).click();
    const taskDialog = page.getByRole("dialog", { name: "Create Task" });
    await taskDialog.getByLabel("Task title").fill("First Lab");
    await taskDialog.getByLabel("Slug").fill("first-lab");
    await taskDialog.getByLabel("Instructions (Markdown)").fill("Build and verify the lab.");
    await taskDialog.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText("Task created")).toBeVisible();

    await page.getByRole("button", { name: "Publish" }).last().click();
    await expect(page.getByText("Task published")).toBeVisible();
  } finally {
    await pool.query("DELETE FROM public.domains WHERE slug = $1", [domainSlug]);
    await pool.query(
      "DELETE FROM public.user_roles WHERE user_id IN (SELECT id FROM public.profiles WHERE email = $1) AND role = 'training_admin'",
      [adminEmail]
    );
    await pool.end();
  }
});
