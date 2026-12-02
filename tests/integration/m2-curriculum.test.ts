// @vitest-environment node
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as markReadHandler } from "@/app/api/v1/content-cards/[cardId]/read/route";
import { GET as listDomainsHandler } from "@/app/api/v1/domains/route";
import { GET as getDomainHandler } from "@/app/api/v1/domains/[slug]/route";
import { GET as getProgressHandler } from "@/app/api/v1/me/progress/route";
import { GET as getTaskHandler } from "@/app/api/v1/tasks/[taskId]/route";
import { POST as toggleStepHandler } from "@/app/api/v1/tasks/[taskId]/steps/[stepId]/toggle/route";
import {
  closeAuthDbPool,
  createAuth,
  createAuthDbPool,
  resetAuthSingleton,
  type AuthInstance,
} from "@/lib/auth";
import { closeDbPool, withUserContext } from "@/lib/db";
import { listAdminCurriculum } from "@/modules/admin";
import { requireActiveUser } from "@/modules/iam";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const REQUIRE_DB_TESTS = process.env.REQUIRE_DB_TESTS === "true";
const TEST_AUTH_DATABASE_URL =
  process.env.TEST_AUTH_DATABASE_URL ??
  "postgres://auth_service:devquest_auth_local@127.0.0.1:5433/devquest_test";
const TEST_MIGRATOR_DATABASE_URL =
  process.env.TEST_MIGRATOR_DATABASE_URL ??
  "postgres://app_migrator:devquest_migrator_local@127.0.0.1:5433/devquest_test";
const TEST_AUTH_SECRET = "devquest-m2-integration-test-secret-key-min-32-chars";

if (REQUIRE_DB_TESTS && !TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required when REQUIRE_DB_TESTS=true.");
}

const describeIfDb = TEST_DATABASE_URL ? describe : describe.skip;

function getCookieHeader(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  const pair = raw.split(";")[0]?.trim() ?? "";
  return pair;
}

describeIfDb("M2 Curriculum, Unlocking, Progress & Domain Manager RLS Integration", () => {
  let appPool: Pool;
  let authPool: Pool;
  let migratorPool: Pool;
  let auth: AuthInstance;

  let studentCookie = "";
  let studentId = "";
  let dmId = "";
  const createdEmails: string[] = [];
  const prevEnv: Record<string, string | undefined> = {};

  beforeAll(async () => {
    prevEnv.DATABASE_URL = process.env.DATABASE_URL;
    prevEnv.AUTH_DATABASE_URL = process.env.AUTH_DATABASE_URL;
    prevEnv.AUTH_SECRET = process.env.AUTH_SECRET;
    prevEnv.NEXT_PUBLIC_APP_URL = process.env.NEXT_PUBLIC_APP_URL;

    process.env.DATABASE_URL = TEST_DATABASE_URL;
    process.env.AUTH_DATABASE_URL = TEST_AUTH_DATABASE_URL;
    process.env.AUTH_SECRET = TEST_AUTH_SECRET;
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

    await closeDbPool();
    await closeAuthDbPool();
    resetAuthSingleton();

    appPool = new Pool({ connectionString: TEST_DATABASE_URL, max: 5 });
    authPool = createAuthDbPool(TEST_AUTH_DATABASE_URL, 3);
    migratorPool = new Pool({ connectionString: TEST_MIGRATOR_DATABASE_URL, max: 3 });

    auth = createAuth({
      pool: authPool,
      secret: TEST_AUTH_SECRET,
      baseURL: "http://localhost:3000",
      trustedOrigins: ["http://localhost:3000"],
      github: null,
      rateLimitEnabled: false,
      includeNextCookiesPlugin: false,
    });

    const studentEmail = `m2-student-${randomUUID()}@test.dev`;
    const dmEmail = `m2-dm-${randomUUID()}@test.dev`;
    createdEmails.push(studentEmail, dmEmail);

    const sRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "M2 Student", email: studentEmail, password: "Password123!" }),
      })
    );
    studentCookie = getCookieHeader(sRes);
    studentId = (await sRes.json()).user.id as string;

    const dmRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({
          name: "M2 Domain Manager",
          email: dmEmail,
          password: "Password123!",
        }),
      })
    );
    dmId = (await dmRes.json()).user.id as string;
    await migratorPool.query(
      `INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'domain_manager') ON CONFLICT DO NOTHING`,
      [dmId]
    );
  });

  afterAll(async () => {
    if (migratorPool && createdEmails.length > 0) {
      await migratorPool.query(`DELETE FROM auth.users WHERE email = ANY($1::text[])`, [
        createdEmails,
      ]);
    }
    await closeDbPool();
    await closeAuthDbPool();
    resetAuthSingleton();
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await appPool?.end();
    await authPool?.end();
    await migratorPool?.end();
  });

  it("lists 8 seeded technical domains (github published, 7 coming_soon) and excludes onboarding", async () => {
    const res = await listDomainsHandler(
      new Request("http://localhost:3000/api/v1/domains?limit=20", {
        headers: { cookie: studentCookie },
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const slugs = (json.data.items as Array<{ slug: string }>).map((d) => d.slug);
    expect(slugs).toHaveLength(8);
    expect(slugs).toContain("github");
    expect(slugs).not.toContain("devquest-orientation");
  });

  it("computes GitHub level unlock status and blocks locked Level 2 tasks with 403", async () => {
    const res = await getDomainHandler(
      new Request("http://localhost:3000/api/v1/domains/github", {
        headers: { cookie: studentCookie },
      }),
      { params: Promise.resolve({ slug: "github" }) }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const levels = json.data.levels as Array<{
      level_number: number;
      unlocked: boolean;
      cards: Array<{ id: string }>;
      tasks: Array<{ id: string }>;
    }>;

    expect(levels).toHaveLength(4);
    expect(levels[0]?.unlocked).toBe(true);
    expect(levels[1]?.unlocked).toBe(false);
    expect(levels[2]?.unlocked).toBe(false);
    expect(levels[3]?.unlocked).toBe(false);

    const level2TaskId = levels[1]!.tasks[0]!.id;
    const lockedTaskRes = await getTaskHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${level2TaskId}`, {
        headers: { cookie: studentCookie },
      }),
      { params: Promise.resolve({ taskId: level2TaskId }) }
    );
    expect(lockedTaskRes.status).toBe(403);
  });

  it("marks content cards read idempotently and toggles task steps under RLS", async () => {
    const cardRes = await migratorPool.query<{ id: string }>(
      `SELECT id FROM public.content_cards WHERE slug = 'cc-1-1-git-mental-model' LIMIT 1`
    );
    const cardId = cardRes.rows[0]!.id;

    const read1 = await markReadHandler(
      new Request(`http://localhost:3000/api/v1/content-cards/${cardId}/read`, {
        method: "POST",
        headers: { cookie: studentCookie, Origin: "http://localhost:3000" },
      }),
      { params: Promise.resolve({ cardId }) }
    );
    expect(read1.status).toBe(200);

    const read2 = await markReadHandler(
      new Request(`http://localhost:3000/api/v1/content-cards/${cardId}/read`, {
        method: "POST",
        headers: { cookie: studentCookie, Origin: "http://localhost:3000" },
      }),
      { params: Promise.resolve({ cardId }) }
    );
    expect(read2.status).toBe(200);

    const taskRes = await migratorPool.query<{ id: string; current_version_id: string }>(
      `SELECT id, current_version_id FROM public.tasks WHERE slug = 't-1-1-starter-repo' LIMIT 1`
    );
    const taskId = taskRes.rows[0]!.id;

    const wsRes = await getTaskHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${taskId}`, {
        headers: { cookie: studentCookie },
      }),
      { params: Promise.resolve({ taskId }) }
    );
    expect(wsRes.status).toBe(200);
    const wsJson = await wsRes.json();
    const stepId = wsJson.data.steps[0].id as string;

    const toggleRes = await toggleStepHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${taskId}/steps/${stepId}/toggle`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: studentCookie,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({ completed: true }),
      }),
      { params: Promise.resolve({ taskId, stepId }) }
    );
    expect(toggleRes.status).toBe(200);
    expect((await toggleRes.json()).data.task_progress.status).toBe("in_progress");

    const progRes = await getProgressHandler(
      new Request("http://localhost:3000/api/v1/me/progress", {
        headers: { cookie: studentCookie },
      })
    );
    expect(progRes.status).toBe(200);
    const progJson = await progRes.json();
    const ghProgress = (progJson.data.domains as Array<{ slug: string; cards_read: number }>).find(
      (d) => d.slug === "github"
    );
    expect(ghProgress?.cards_read).toBeGreaterThanOrEqual(1);
  });

  it("blocks cyclic task prerequisites and isolates domain_manager writes to assigned domains", async () => {
    const tasksRes = await migratorPool.query<{ id: string }>(
      `SELECT id FROM public.tasks WHERE slug IN ('t-1-1-starter-repo', 't-1-2-atomic-commits') ORDER BY slug`
    );
    const t11Id = tasksRes.rows[0]!.id;
    const t12Id = tasksRes.rows[1]!.id;

    // t-1-2 already recommends t-1-1 in seed; attempting t-1-1 -> t-1-2 creates a cycle
    await expect(
      migratorPool.query(
        `INSERT INTO public.task_prerequisites (task_id, prerequisite_task_id, prerequisite_type)
         VALUES ($1, $2, 'required')`,
        [t11Id, t12Id]
      )
    ).rejects.toThrow(/Cyclic task prerequisite/);

    // Assign domain_manager ONLY to github; updating coming_soon frontend domain must affect 0 rows
    const doms = await migratorPool.query<{ id: string; slug: string }>(
      `SELECT id, slug FROM public.domains WHERE slug IN ('github', 'frontend')`
    );
    const githubId = doms.rows.find((d) => d.slug === "github")!.id;
    const frontendId = doms.rows.find((d) => d.slug === "frontend")!.id;

    await migratorPool.query(
      `INSERT INTO public.domain_managers (domain_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [githubId, dmId]
    );

    const allowedUpdate = await withUserContext(
      dmId,
      (client) =>
        client.query(`UPDATE public.domains SET sort_order = 1 WHERE id = $1 RETURNING id`, [
          githubId,
        ]),
      appPool
    );
    expect(allowedUpdate.rowCount).toBe(1);

    const crossDomainUpdate = await withUserContext(
      dmId,
      (client) =>
        client.query(`UPDATE public.domains SET title = 'Hacked' WHERE id = $1 RETURNING id`, [
          frontendId,
        ]),
      appPool
    );
    expect(crossDomainUpdate.rowCount).toBe(0);

    // Admin curriculum loader respects domain_manager scoping and blocks students
    const studentCtx = await requireActiveUser(studentId, appPool);
    await expect(listAdminCurriculum(studentCtx, appPool)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const dmCtx = await requireActiveUser(dmId, appPool);
    const dmCurriculum = await listAdminCurriculum(dmCtx, appPool);
    expect(dmCurriculum.domains.map((d) => d.slug)).toEqual(["github"]);
    expect(dmCurriculum.domains[0]!.levels.length).toBeGreaterThanOrEqual(1);
    expect(dmCurriculum.assignableManagers).toEqual([]);
  });
});
