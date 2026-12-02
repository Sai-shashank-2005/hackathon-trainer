// @vitest-environment node
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as listAchievementsHandler } from "@/app/api/v1/achievements/route";
import { GET as getDomainLbHandler } from "@/app/api/v1/leaderboards/domains/[domainId]/route";
import { GET as getGlobalLbHandler } from "@/app/api/v1/leaderboards/global/route";
import { GET as getWeeklyLbHandler } from "@/app/api/v1/leaderboards/weekly/route";
import { GET as getXpLedgerHandler } from "@/app/api/v1/me/xp-ledger/route";
import { GET as getFirstBloodHandler } from "@/app/api/v1/tasks/[taskId]/first-blood/route";
import { POST as submitTaskHandler } from "@/app/api/v1/tasks/[taskId]/submissions/route";
import { POST as toggleStepHandler } from "@/app/api/v1/tasks/[taskId]/steps/[stepId]/toggle/route";
import { POST as signUploadHandler } from "@/app/api/v1/uploads/sign/route";
import {
  closeAuthDbPool,
  createAuth,
  createAuthDbPool,
  resetAuthSingleton,
  type AuthInstance,
} from "@/lib/auth";
import { closeDbPool, withUserContext } from "@/lib/db";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const REQUIRE_DB_TESTS = process.env.REQUIRE_DB_TESTS === "true";
const TEST_AUTH_DATABASE_URL =
  process.env.TEST_AUTH_DATABASE_URL ??
  "postgres://auth_service:devquest_auth_local@127.0.0.1:5433/devquest_test";
const TEST_MIGRATOR_DATABASE_URL =
  process.env.TEST_MIGRATOR_DATABASE_URL ??
  "postgres://app_migrator:devquest_migrator_local@127.0.0.1:5433/devquest_test";
const TEST_AUTH_SECRET = "devquest-m3-integration-test-secret-key-min-32-chars";

if (REQUIRE_DB_TESTS && !TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required when REQUIRE_DB_TESTS=true.");
}

const describeIfDb = TEST_DATABASE_URL ? describe : describe.skip;

function getCookieHeader(res: Response): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0]?.trim() ?? "";
}

describeIfDb("M3 Submissions, Evaluation, First Blood Concurrency & Gamification", () => {
  let appPool: Pool;
  let authPool: Pool;
  let migratorPool: Pool;
  let auth: AuthInstance;

  const createdEmails: string[] = [];
  const createdTaskIds: string[] = [];
  const prevEnv: Record<string, string | undefined> = {};

  async function createStudent(prefix: string) {
    const email = `${prefix}-${randomUUID()}@test.dev`;
    createdEmails.push(email);
    const res = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: prefix, email, password: "Password123!" }),
      })
    );
    const json = await res.json();
    return { id: json.user.id as string, cookie: getCookieHeader(res), email };
  }

  beforeAll(async () => {
    prevEnv.DATABASE_URL = process.env.DATABASE_URL;
    prevEnv.AUTH_DATABASE_URL = process.env.AUTH_DATABASE_URL;
    prevEnv.AUTH_SECRET = process.env.AUTH_SECRET;
    prevEnv.NEXT_PUBLIC_APP_URL = process.env.NEXT_PUBLIC_APP_URL;
    prevEnv.S3_ENDPOINT = process.env.S3_ENDPOINT;
    prevEnv.S3_ACCESS_KEY = process.env.S3_ACCESS_KEY;
    prevEnv.S3_SECRET_KEY = process.env.S3_SECRET_KEY;

    process.env.DATABASE_URL = TEST_DATABASE_URL;
    process.env.AUTH_DATABASE_URL = TEST_AUTH_DATABASE_URL;
    process.env.AUTH_SECRET = TEST_AUTH_SECRET;
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.S3_ENDPOINT = "http://127.0.0.1:9000";
    process.env.S3_ACCESS_KEY = "minio-test";
    process.env.S3_SECRET_KEY = "minio-secret";

    await closeDbPool();
    await closeAuthDbPool();
    resetAuthSingleton();

    appPool = new Pool({ connectionString: TEST_DATABASE_URL, max: 30 });
    authPool = createAuthDbPool(TEST_AUTH_DATABASE_URL, 5);
    migratorPool = new Pool({ connectionString: TEST_MIGRATOR_DATABASE_URL, max: 5 });

    auth = createAuth({
      pool: authPool,
      secret: TEST_AUTH_SECRET,
      baseURL: "http://localhost:3000",
      trustedOrigins: ["http://localhost:3000"],
      github: null,
      rateLimitEnabled: false,
      includeNextCookiesPlugin: false,
    });
  });

  afterAll(async () => {
    if (migratorPool) {
      const client = await migratorPool.connect();
      try {
        await client.query("BEGIN");
        await client.query(
          "ALTER TABLE public.submission_reviews DISABLE TRIGGER trg_submission_reviews_immutable"
        );
        await client.query("ALTER TABLE public.xp_ledger DISABLE TRIGGER trg_xp_ledger_immutable");
        if (createdEmails.length > 0) {
          await client.query(
            `DELETE FROM public.xp_ledger WHERE user_id IN (SELECT id FROM auth.users WHERE email = ANY($1::text[]))`,
            [createdEmails]
          );
        }
        if (createdTaskIds.length > 0) {
          await client.query(`DELETE FROM public.tasks WHERE id = ANY($1::uuid[])`, [
            createdTaskIds,
          ]);
        }
        if (createdEmails.length > 0) {
          await client.query(`DELETE FROM auth.users WHERE email = ANY($1::text[])`, [
            createdEmails,
          ]);
        }
        await client.query(
          "ALTER TABLE public.submission_reviews ENABLE TRIGGER trg_submission_reviews_immutable"
        );
        await client.query("ALTER TABLE public.xp_ledger ENABLE TRIGGER trg_xp_ledger_immutable");
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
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
  }, 30000);

  it("auto-evaluates Orientation task, awards XP + achievement, and replays idempotency key safely", async () => {
    const student = await createStudent("m3-orient");
    const taskRes = await migratorPool.query<{ id: string; current_version_id: string }>(
      `SELECT id, current_version_id FROM public.tasks WHERE slug = 'complete-devquest-setup'`
    );
    const taskId = taskRes.rows[0]!.id;
    const stepsRes = await migratorPool.query<{ id: string }>(
      `SELECT id FROM public.task_steps WHERE task_version_id = $1`,
      [taskRes.rows[0]!.current_version_id]
    );

    // Complete required subtasks first
    for (const step of stepsRes.rows) {
      const tRes = await toggleStepHandler(
        new Request(`http://localhost:3000/api/v1/tasks/${taskId}/steps/${step.id}/toggle`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: student.cookie,
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ completed: true }),
        }),
        { params: Promise.resolve({ taskId, stepId: step.id }) }
      );
      expect(tRes.status).toBe(200);
    }

    const idemKey = `orient-${randomUUID()}`;
    const sub1 = await submitTaskHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${taskId}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
          cookie: student.cookie,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          submission_text: "I want to master Git workflows and ship a reliable hackathon MVP.",
        }),
      }),
      { params: Promise.resolve({ taskId }) }
    );
    expect(sub1.status).toBe(201);
    const sub1Json = await sub1.json();
    expect(sub1Json.data.submission.status).toBe("approved");
    expect(sub1Json.data.evaluation.xp_awarded).toBe(25);

    // Idempotency replay returns 200 without duplicating XP
    const replay = await submitTaskHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${taskId}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
          cookie: student.cookie,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          submission_text: "I want to master Git workflows and ship a reliable hackathon MVP.",
        }),
      }),
      { params: Promise.resolve({ taskId }) }
    );
    expect(replay.status).toBe(200);
    expect((await replay.json()).data.replayed).toBe(true);

    // Duplicate new submission for already-approved task rejected with 409
    const dup = await submitTaskHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${taskId}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `orient-dup-${randomUUID()}`,
          cookie: student.cookie,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          submission_text: "Trying to farm XP again for the same task!",
        }),
      }),
      { params: Promise.resolve({ taskId }) }
    );
    expect(dup.status).toBe(409);

    // Check XP ledger, achievements, and leaderboards
    const ledgerRes = await getXpLedgerHandler(
      new Request("http://localhost:3000/api/v1/me/xp-ledger", {
        headers: { cookie: student.cookie },
      })
    );
    expect(ledgerRes.status).toBe(200);
    const ledgerItems = (await ledgerRes.json()).data.items as Array<{ xp_delta: number }>;
    const totalFromLedger = ledgerItems.reduce((acc, r) => acc + r.xp_delta, 0);
    expect(totalFromLedger).toBe(40); // 25 XP task + 15 XP 'first-step' achievement

    const achRes = await listAchievementsHandler(
      new Request("http://localhost:3000/api/v1/achievements", {
        headers: { cookie: student.cookie },
      })
    );
    expect(achRes.status).toBe(200);
    const achs = (await achRes.json()).data.items as Array<{
      slug: string;
      awarded_at: string | null;
    }>;
    expect(achs.find((a) => a.slug === "first-step")?.awarded_at).toBeTruthy();

    const globalLb = await getGlobalLbHandler(
      new Request("http://localhost:3000/api/v1/leaderboards/global", {
        headers: { cookie: student.cookie },
      })
    );
    expect(globalLb.status).toBe(200);
    expect((await globalLb.json()).data.my_rank.total_xp).toBe(40);

    const weeklyLb = await getWeeklyLbHandler(
      new Request("http://localhost:3000/api/v1/leaderboards/weekly", {
        headers: { cookie: student.cookie },
      })
    );
    expect(weeklyLb.status).toBe(200);
  });

  it("blocks SSRF URLs, unauthorized upload paths, bad MIME types, and direct xp_ledger writes", async () => {
    const studentA = await createStudent("m3-ssrf-a");
    const studentB = await createStudent("m3-ssrf-b");

    const taskRes = await migratorPool.query<{ id: string; level_id: string }>(
      `SELECT id, level_id FROM public.tasks WHERE slug = 't-1-1-starter-repo'`
    );
    const taskId = taskRes.rows[0]!.id;

    for (const badUrl of [
      "http://github.com/org/repo",
      "https://127.0.0.1/admin",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/internal",
    ]) {
      const res = await submitTaskHandler(
        new Request(`http://localhost:3000/api/v1/tasks/${taskId}/submissions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": `ssrf-${randomUUID()}`,
            cookie: studentA.cookie,
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ github_url: badUrl }),
        }),
        { params: Promise.resolve({ taskId }) }
      );
      expect(res.status).toBe(400);
    }

    // Signed upload MIME & size checks
    const badMime = await signUploadHandler(
      new Request("http://localhost:3000/api/v1/uploads/sign", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: studentA.cookie,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          task_id: taskId,
          file_name: "payload.sh",
          mime_type: "application/x-sh",
          file_size_bytes: 200,
        }),
      })
    );
    expect(badMime.status).toBe(400);

    const okSign = await signUploadHandler(
      new Request("http://localhost:3000/api/v1/uploads/sign", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: studentA.cookie,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          task_id: taskId,
          file_name: "diagram.png",
          mime_type: "image/png",
          file_size_bytes: 2048,
        }),
      })
    );
    expect(okSign.status).toBe(200);
    const signedPath = (await okSign.json()).data.storage_path as string;

    // Student B cannot attach Student A's storage path
    const stolenAttach = await submitTaskHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${taskId}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `stolen-${randomUUID()}`,
          cookie: studentB.cookie,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          github_url: "https://github.com/octocat/hello-world",
          attachment_paths: [signedPath],
        }),
      }),
      { params: Promise.resolve({ taskId }) }
    );
    expect(stolenAttach.status).toBe(403);

    // Direct xp_ledger / user_stats / challenge_winners writes denied by RLS/grants
    await expect(
      withUserContext(
        studentA.id,
        (c) =>
          c.query(
            `INSERT INTO public.xp_ledger (user_id, event_type, xp_delta, idempotency_key)
             VALUES ($1, 'task_completion', 9999, $2)`,
            [studentA.id, `cheat-${randomUUID()}`]
          ),
        appPool
      )
    ).rejects.toThrow();

    await expect(
      withUserContext(
        studentA.id,
        (c) =>
          c.query(`UPDATE public.user_stats SET total_xp = 99999 WHERE user_id = $1`, [
            studentA.id,
          ]),
        appPool
      )
    ).rejects.toThrow();
  });

  it("enforces exact-once First Blood winner under 200 concurrent submissions", async () => {
    const levelRes = await migratorPool.query<{ id: string; domain_id: string }>(
      `SELECT l.id, l.domain_id FROM public.levels l
       JOIN public.domains d ON d.id = l.domain_id
       WHERE d.slug = 'github' AND l.level_number = 1`
    );
    const levelId = levelRes.rows[0]!.id;
    const domainId = levelRes.rows[0]!.domain_id;

    const fbTaskId = randomUUID();
    const fbVerId = randomUUID();
    createdTaskIds.push(fbTaskId);

    await migratorPool.query(
      `INSERT INTO public.tasks (
         id, level_id, slug, title, task_type, evaluation_mode, submission_format,
         xp_reward, first_blood_bonus_xp, is_first_blood_eligible, status, sort_order, published_at
       ) VALUES (
         $1, $2, $3, 'Concurrent First Blood Race Task', 'reading', 'auto', 'text',
         50, 100, true, 'published', 99, now()
       )`,
      [fbTaskId, levelId, `fb-race-${fbTaskId.slice(0, 8)}`]
    );
    await migratorPool.query(
      `INSERT INTO public.task_versions (
         id, task_id, version_number, instructions_md, verification_config, xp_reward, first_blood_bonus_xp
       ) VALUES ($1, $2, 1, 'Race test', '{"min_text_length": 5}'::jsonb, 50, 100)`,
      [fbVerId, fbTaskId]
    );
    await migratorPool.query(`UPDATE public.tasks SET current_version_id = $1 WHERE id = $2`, [
      fbVerId,
      fbTaskId,
    ]);

    // Seed 200 active users directly for fast concurrency stress test
    const userIds: string[] = [];
    for (let i = 0; i < 200; i++) {
      const uid = randomUUID();
      const email = `fb-racer-${i}-${uid}@test.dev`;
      createdEmails.push(email);
      userIds.push(uid);
    }

    await migratorPool.query(
      `INSERT INTO auth.users (id, email, email_verified, name)
       SELECT u_id, u_email, true, 'Racer'
       FROM unnest($1::uuid[], $2::text[]) AS t(u_id, u_email)`,
      [userIds, userIds.map((id, idx) => `fb-racer-${idx}-${id}@test.dev`)]
    );
    await migratorPool.query(
      `SELECT public.provision_new_user(u_id, u_email, 'Racer')
       FROM unnest($1::uuid[], $2::text[]) AS t(u_id, u_email)`,
      [userIds, userIds.map((id, idx) => `fb-racer-${idx}-${id}@test.dev`)]
    );

    // Fire 200 concurrent submission + evaluation transactions!
    const results = await Promise.all(
      userIds.map((uid) =>
        withUserContext(
          uid,
          async (client) => {
            const subRes = await client.query<{ id: string }>(
              `INSERT INTO public.submissions (
                 user_id, task_id, task_version_id, submission_format,
                 submission_text, status, attempt_number, idempotency_key
               ) VALUES ($1, $2, $3, 'text', 'Concurrent submission', 'pending', 1, $4)
               RETURNING id`,
              [uid, fbTaskId, fbVerId, `race-${uid}`]
            );
            const subId = subRes.rows[0]!.id;
            const evalRes = await client.query<{
              evaluate_submission: { xp_awarded: number; first_blood_awarded: number };
            }>(
              `SELECT public.evaluate_submission($1, NULL, 'approved', 'Race auto-approved', '{}'::jsonb) AS evaluate_submission`,
              [subId]
            );
            return evalRes.rows[0]!.evaluate_submission;
          },
          appPool
        )
      )
    );

    const fbWinners = results.filter((r) => r.first_blood_awarded === 100);
    expect(fbWinners).toHaveLength(1);
    expect(results.every((r) => r.xp_awarded === 50)).toBe(true);

    const cwCount = await migratorPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.challenge_winners WHERE task_id = $1`,
      [fbTaskId]
    );
    expect(Number(cwCount.rows[0]?.count)).toBe(1);

    const fbLedgerCount = await migratorPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.xp_ledger WHERE task_id = $1 AND event_type = 'first_blood_bonus'`,
      [fbTaskId]
    );
    expect(Number(fbLedgerCount.rows[0]?.count)).toBe(1);

    // Verify first-blood endpoint and domain leaderboard endpoint
    const student = await createStudent("m3-fb-reader");
    const fbRes = await getFirstBloodHandler(
      new Request(`http://localhost:3000/api/v1/tasks/${fbTaskId}/first-blood`, {
        headers: { cookie: student.cookie },
      }),
      { params: Promise.resolve({ taskId: fbTaskId }) }
    );
    expect(fbRes.status).toBe(200);
    expect((await fbRes.json()).data.claimed).toBe(true);

    const domLbRes = await getDomainLbHandler(
      new Request(`http://localhost:3000/api/v1/leaderboards/domains/${domainId}`, {
        headers: { cookie: student.cookie },
      }),
      { params: Promise.resolve({ domainId }) }
    );
    expect(domLbRes.status).toBe(200);
    expect((await domLbRes.json()).data.entries.length).toBeGreaterThanOrEqual(1);
  }, 30000);
});
