// @vitest-environment node
import { POST as setPasswordHandler } from "@/app/api/v1/admin/students/[studentId]/password/route";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as publishAnnouncementHandler } from "@/app/api/v1/admin/announcements/route";
import { GET as getAdminAnalyticsHandler } from "@/app/api/v1/admin/analytics/overview/route";
import { GET as listAuditLogsHandler } from "@/app/api/v1/admin/audit-logs/route";
import { POST as updateCohortMembersHandler } from "@/app/api/v1/admin/cohorts/[cohortId]/members/route";
import { POST as createCohortHandler } from "@/app/api/v1/admin/cohorts/route";
import { PATCH as updateCompetitionHandler } from "@/app/api/v1/admin/competitions/[competitionId]/route";
import { POST as createCompetitionHandler } from "@/app/api/v1/admin/competitions/route";
import { PUT as assignDomainManagersHandler } from "@/app/api/v1/admin/domains/[domainId]/managers/route";
import { PATCH as updateDomainHandler } from "@/app/api/v1/admin/domains/[domainId]/route";
import { POST as createDomainHandler } from "@/app/api/v1/admin/domains/route";
import { POST as adjustXpHandler } from "@/app/api/v1/admin/gamification/xp-adjustments/route";
import { POST as createTaskHandler } from "@/app/api/v1/admin/levels/[levelId]/tasks/route";
import { POST as importStudentsHandler } from "@/app/api/v1/admin/students/import/route";
import { PATCH as updateStudentStatusHandler } from "@/app/api/v1/admin/students/[studentId]/status/route";
import { POST as createStudentHandler } from "@/app/api/v1/admin/students/route";
import { POST as reviewSubmissionHandler } from "@/app/api/v1/admin/submissions/[submissionId]/review/route";
import { GET as listAdminSubmissionsHandler } from "@/app/api/v1/admin/submissions/route";
import { POST as publishTaskHandler } from "@/app/api/v1/admin/tasks/[taskId]/publish/route";
import { PATCH as updateTaskHandler } from "@/app/api/v1/admin/tasks/[taskId]/route";
import { PUT as assignUserRolesHandler } from "@/app/api/v1/admin/users/[userId]/roles/route";
import { GET as getCompetitionHandler } from "@/app/api/v1/competitions/[slug]/route";
import { POST as joinCompetitionHandler } from "@/app/api/v1/competitions/[slug]/join/route";
import { PATCH as updateNotifPrefsHandler } from "@/app/api/v1/me/notification-preferences/route";
import { POST as readAllNotificationsHandler } from "@/app/api/v1/notifications/read-all/route";
import { POST as readNotificationHandler } from "@/app/api/v1/notifications/[notificationId]/read/route";
import { GET as listNotificationsHandler } from "@/app/api/v1/notifications/route";
import { POST as submitTaskHandler } from "@/app/api/v1/tasks/[taskId]/submissions/route";
import {
  closeAuthDbPool,
  createAuth,
  createAuthDbPool,
  resetAuthSingleton,
  type AuthInstance,
} from "@/lib/auth";
import { closeDbPool } from "@/lib/db";
import { runCompetitionSyncAndAlerts, runWeeklyXpReset } from "../../db/worker/index";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const REQUIRE_DB_TESTS = process.env.REQUIRE_DB_TESTS === "true";
const TEST_AUTH_DATABASE_URL =
  process.env.TEST_AUTH_DATABASE_URL ??
  "postgres://auth_service:devquest_auth_local@127.0.0.1:5433/devquest_test";
const TEST_MIGRATOR_DATABASE_URL =
  process.env.TEST_MIGRATOR_DATABASE_URL ??
  "postgres://app_migrator:devquest_migrator_local@127.0.0.1:5433/devquest_test";
const TEST_AUTH_SECRET = "devquest-m4-m5-integration-test-secret-min-32-chars";

if (REQUIRE_DB_TESTS && !TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required when REQUIRE_DB_TESTS=true.");
}

const describeIfDb = TEST_DATABASE_URL ? describe : describe.skip;

function getCookieHeader(res: Response): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0]?.trim() ?? "";
}

describeIfDb("M4 & M5 Admin Ops, Six-Role RBAC, Competitions, Notifications & Worker", () => {
  let authPool: Pool;
  let migratorPool: Pool;
  let auth: AuthInstance;

  const createdUserIds: string[] = [];
  const createdDomainIds: string[] = [];
  const createdCohortIds: string[] = [];
  const createdCompetitionIds: string[] = [];
  const createdAnnouncementIds: string[] = [];
  const prevEnv: Record<string, string | undefined> = {};

  async function createUser(prefix: string, roles: string[] = ["student"]) {
    const email = `${prefix}-${randomUUID()}@test.dev`;
    const res = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: prefix, email, password: "Password123!" }),
      })
    );
    const json = await res.json();
    const userId = json.user.id as string;
    createdUserIds.push(userId);

    for (const role of roles) {
      if (role === "student") continue;
      await migratorPool.query(
        `INSERT INTO public.user_roles (user_id, role, granted_by)
         VALUES ($1, $2::public.app_role, $1)
         ON CONFLICT DO NOTHING`,
        [userId, role]
      );
    }

    return { id: userId, email, cookie: getCookieHeader(res) };
  }

  function makeJsonRequest(
    path: string,
    method: string,
    cookie: string,
    body?: unknown,
    extraHeaders?: Record<string, string>
  ) {
    return new Request(`http://localhost:3000${path}`, {
      method,
      headers: {
        Origin: "http://localhost:3000",
        Cookie: cookie,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(extraHeaders ?? {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  }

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
      await migratorPool.query("BEGIN");
      await migratorPool.query(`
        ALTER TABLE public.xp_ledger DISABLE TRIGGER USER;
        ALTER TABLE public.submission_reviews DISABLE TRIGGER USER;
        ALTER TABLE public.admin_audit_logs DISABLE TRIGGER USER;
      `);

      if (createdCompetitionIds.length > 0) {
        await migratorPool.query(`DELETE FROM public.competitions WHERE id = ANY($1::uuid[])`, [
          createdCompetitionIds,
        ]);
      }
      if (createdAnnouncementIds.length > 0) {
        await migratorPool.query(`DELETE FROM public.announcements WHERE id = ANY($1::uuid[])`, [
          createdAnnouncementIds,
        ]);
      }
      if (createdDomainIds.length > 0) {
        await migratorPool.query(`DELETE FROM public.xp_ledger WHERE domain_id = ANY($1::uuid[])`, [
          createdDomainIds,
        ]);
        await migratorPool.query(`DELETE FROM public.domains WHERE id = ANY($1::uuid[])`, [
          createdDomainIds,
        ]);
      }
      if (createdCohortIds.length > 0) {
        await migratorPool.query(`DELETE FROM public.cohorts WHERE id = ANY($1::uuid[])`, [
          createdCohortIds,
        ]);
      }
      if (createdUserIds.length > 0) {
        await migratorPool.query(
          `DELETE FROM public.xp_ledger WHERE user_id = ANY($1::uuid[]) OR created_by = ANY($1::uuid[])`,
          [createdUserIds]
        );
        await migratorPool.query(
          `DELETE FROM public.submission_reviews WHERE reviewer_id = ANY($1::uuid[])`,
          [createdUserIds]
        );
        await migratorPool.query(
          `DELETE FROM public.admin_audit_logs WHERE actor_id = ANY($1::uuid[]) OR entity_id = ANY($1::uuid[])`,
          [createdUserIds]
        );
        await migratorPool.query(
          `DELETE FROM public.notifications WHERE user_id = ANY($1::uuid[])`,
          [createdUserIds]
        );
        await migratorPool.query(`DELETE FROM public.profiles WHERE id = ANY($1::uuid[])`, [
          createdUserIds,
        ]);
        await migratorPool.query(`DELETE FROM auth.users WHERE id = ANY($1::uuid[])`, [
          createdUserIds,
        ]);
      }

      await migratorPool.query(`
        ALTER TABLE public.xp_ledger ENABLE TRIGGER USER;
        ALTER TABLE public.submission_reviews ENABLE TRIGGER USER;
        ALTER TABLE public.admin_audit_logs ENABLE TRIGGER USER;
      `);
      await migratorPool.query("COMMIT");
    }

    await closeDbPool();
    await closeAuthDbPool();
    if (migratorPool) await migratorPool.end();

    for (const key of Object.keys(prevEnv)) {
      if (prevEnv[key] === undefined) delete process.env[key];
      else process.env[key] = prevEnv[key];
    }
  });

  it("enforces 6-role RBAC boundaries and supports cohorts, single student invite, and 250-row CSV import", async () => {
    const superAdmin = await createUser("m4-super", ["student", "super_admin"]);
    const trainingAdmin = await createUser("m4-tadmin", ["student", "training_admin"]);
    const student = await createUser("m4-stud", ["student"]);
    const assignedDm = await createUser("m4-dm-a", ["student", "domain_manager"]);
    const unassignedDm = await createUser("m4-dm-b", ["student", "domain_manager"]);

    // 1. Student is forbidden from accessing /api/v1/admin/*
    const deniedAnalytics = await getAdminAnalyticsHandler(
      makeJsonRequest("/api/v1/admin/analytics/overview", "GET", student.cookie)
    );
    expect(deniedAnalytics.status).toBe(403);

    // 2. training_admin cannot grant super_admin role
    const escalateRes = await assignUserRolesHandler(
      makeJsonRequest(`/api/v1/admin/users/${student.id}/roles`, "PUT", trainingAdmin.cookie, {
        roles: ["student", "super_admin"],
      }),
      { params: Promise.resolve({ userId: student.id }) }
    );
    expect(escalateRes.status).toBe(403);

    // 3. super_admin CAN grant and update roles cleanly
    const grantEvalRes = await assignUserRolesHandler(
      makeJsonRequest(`/api/v1/admin/users/${student.id}/roles`, "PUT", superAdmin.cookie, {
        roles: ["student", "evaluator"],
      }),
      { params: Promise.resolve({ userId: student.id }) }
    );
    expect(grantEvalRes.status).toBe(200);
    // Revert back to student-only
    await assignUserRolesHandler(
      makeJsonRequest(`/api/v1/admin/users/${student.id}/roles`, "PUT", superAdmin.cookie, {
        roles: ["student"],
      }),
      { params: Promise.resolve({ userId: student.id }) }
    );

    // 4. Create cohort, add student, create single student, suspend/activate student
    const cohortRes = await createCohortHandler(
      makeJsonRequest("/api/v1/admin/cohorts", "POST", trainingAdmin.cookie, {
        name: "M4 Batch",
        slug: `m4-batch-${randomUUID().slice(0, 8)}`,
      })
    );
    expect(cohortRes.status).toBe(201);
    const cohortId = (await cohortRes.json()).data.cohort.id as string;
    createdCohortIds.push(cohortId);

    const cohortMembersRes = await updateCohortMembersHandler(
      makeJsonRequest(`/api/v1/admin/cohorts/${cohortId}/members`, "POST", trainingAdmin.cookie, {
        add_user_ids: [student.id],
        remove_user_ids: [],
      }),
      { params: Promise.resolve({ cohortId }) }
    );
    expect(cohortMembersRes.status).toBe(200);

    const singleEmail = `single-${randomUUID()}@test.dev`;
    const createSingleRes = await createStudentHandler(
      makeJsonRequest("/api/v1/admin/students", "POST", trainingAdmin.cookie, {
        email: singleEmail,
        full_name: "Invited Single Student",
        cohort_id: cohortId,
      })
    );
    expect(createSingleRes.status).toBe(201);
    const createdProfileId = (await createSingleRes.json()).data.student.id as string;
    createdUserIds.push(createdProfileId);

    // Suspend then re-activate created profile
    const suspRes = await updateStudentStatusHandler(
      makeJsonRequest(
        `/api/v1/admin/students/${createdProfileId}/status`,
        "PATCH",
        trainingAdmin.cookie,
        { status: "suspended", reason: "Policy check during M4 test" }
      ),
      { params: Promise.resolve({ studentId: createdProfileId }) }
    );
    expect(suspRes.status).toBe(200);

    // 5. 250-row CSV bulk import with 1 duplicate email row + cohort assignment
    const batchSuffix = randomUUID().slice(0, 8);
    const csvRows = ["email,full_name,username"];
    for (let i = 0; i < 250; i++) {
      csvRows.push(`csv-${batchSuffix}-${i}@test.dev,CSV Learner ${i},csv_${batchSuffix}_${i}`);
    }
    csvRows.push(`csv-${batchSuffix}-0@test.dev,Duplicate CSV Row,csv_dup`);

    const importRes = await importStudentsHandler(
      makeJsonRequest("/api/v1/admin/students/import", "POST", trainingAdmin.cookie, {
        csv_content: csvRows.join("\n"),
        default_cohort_id: cohortId,
      })
    );
    expect(importRes.status).toBe(200);
    const importData = (await importRes.json()).data;
    expect(importData.created).toBe(250);
    expect(importData.skipped).toBe(1);

    const importedUsersRes = await migratorPool.query<{ id: string }>(
      `SELECT id FROM public.profiles WHERE email LIKE $1`,
      [`csv-${batchSuffix}-%`]
    );
    for (const r of importedUsersRes.rows) {
      createdUserIds.push(r.id);
    }

    // 6. Domain + domain_manager scope check
    const domRes = await createDomainHandler(
      makeJsonRequest("/api/v1/admin/domains", "POST", trainingAdmin.cookie, {
        slug: `m4-domain-${batchSuffix}`,
        title: "M4 Systems Domain",
        status: "published",
      })
    );
    expect(domRes.status).toBe(201);
    const domainId = (await domRes.json()).data.domain.id as string;
    createdDomainIds.push(domainId);

    await assignDomainManagersHandler(
      makeJsonRequest(`/api/v1/admin/domains/${domainId}/managers`, "PUT", trainingAdmin.cookie, {
        user_ids: [assignedDm.id],
      }),
      { params: Promise.resolve({ domainId }) }
    );

    const unassignedEdit = await updateDomainHandler(
      makeJsonRequest(`/api/v1/admin/domains/${domainId}`, "PATCH", unassignedDm.cookie, {
        title: "Unauthorized Change",
      }),
      { params: Promise.resolve({ domainId }) }
    );
    expect(unassignedEdit.status).toBe(403);

    const assignedEdit = await updateDomainHandler(
      makeJsonRequest(`/api/v1/admin/domains/${domainId}`, "PATCH", assignedDm.cookie, {
        title: "M4 Systems Updated",
      }),
      { params: Promise.resolve({ domainId }) }
    );
    expect(assignedEdit.status).toBe(200);

    // Verify audit logs recorded the actions cleanly
    const auditRes = await listAuditLogsHandler(
      makeJsonRequest("/api/v1/admin/audit-logs?entity_type=profile", "GET", superAdmin.cookie)
    );
    expect(auditRes.status).toBe(200);
    const auditItems = (await auditRes.json()).data.items as Array<{ action: string }>;
    expect(auditItems.some((a) => a.action === "user.roles_updated")).toBe(true);
  });

  it("supports task versioning, manual review + XP/audit/notification, XP idempotency, and competitions", async () => {
    const suffix = randomUUID().slice(0, 8);
    const trainingAdmin = await createUser("m4-ops-tadmin", ["student", "training_admin"]);
    const evaluator = await createUser("m4-ops-eval", ["student", "evaluator"]);
    const dmScoped = await createUser("m4-ops-dm", ["student", "domain_manager"]);
    const student = await createUser("m4-ops-stud", ["student"]);

    // Create domain + level via migrator for levelId, assign dmScoped ONLY elsewhere (not this domain)
    const domRes = await createDomainHandler(
      makeJsonRequest("/api/v1/admin/domains", "POST", trainingAdmin.cookie, {
        slug: `m4-ops-dom-${suffix}`,
        title: "M4 Ops Domain",
        status: "published",
      })
    );
    const domainId = (await domRes.json()).data.domain.id as string;
    createdDomainIds.push(domainId);

    const lvlRes = await migratorPool.query<{ id: string }>(
      `INSERT INTO public.levels (domain_id, level_number, slug, title, unlock_rule, status)
       VALUES ($1, 1, 'lvl-1', 'Level 1', 'always_open', 'published')
       RETURNING id`,
      [domainId]
    );
    const levelId = lvlRes.rows[0]!.id;

    // 1. Create + publish + edit published task (creates v2!)
    const createTaskRes = await createTaskHandler(
      makeJsonRequest(`/api/v1/admin/levels/${levelId}/tasks`, "POST", trainingAdmin.cookie, {
        slug: `m4-task-${suffix}`,
        title: "Manual Review Challenge",
        task_type: "github_task",
        evaluation_mode: "manual",
        submission_format: "github_url",
        xp_reward: 120,
        instructions_md: "Submit your GitHub PR link.",
      }),
      { params: Promise.resolve({ levelId }) }
    );
    expect(createTaskRes.status).toBe(201);
    const taskId = (await createTaskRes.json()).data.task.id as string;

    const pubRes = await publishTaskHandler(
      makeJsonRequest(`/api/v1/admin/tasks/${taskId}/publish`, "POST", trainingAdmin.cookie, {
        status: "published",
      }),
      { params: Promise.resolve({ taskId }) }
    );
    expect(pubRes.status).toBe(200);

    const patchTaskRes = await updateTaskHandler(
      makeJsonRequest(`/api/v1/admin/tasks/${taskId}`, "PATCH", trainingAdmin.cookie, {
        title: "Manual Review Challenge v2",
        summary: "Clarified grading criteria",
        instructions_md: "Submit your GitHub PR link with tests.",
      }),
      { params: Promise.resolve({ taskId }) }
    );
    expect(patchTaskRes.status).toBe(200);
    const verCheck = await migratorPool.query<{ version_number: number }>(
      `SELECT version_number FROM public.task_versions WHERE task_id = $1 ORDER BY version_number ASC`,
      [taskId]
    );
    expect(verCheck.rows.map((r) => r.version_number)).toEqual([1, 2]);

    // 2. Create active competition including this task, student joins + duplicate join returns 409
    const compRes = await createCompetitionHandler(
      makeJsonRequest("/api/v1/admin/competitions", "POST", trainingAdmin.cookie, {
        slug: `m4-comp-${suffix}`,
        title: "Weekend Build Sprint",
        starts_at: new Date(Date.now() - 60_000).toISOString(),
        ends_at: new Date(Date.now() + 3600_000).toISOString(),
        task_ids: [taskId],
      })
    );
    expect(compRes.status).toBe(201);
    const competitionId = (await compRes.json()).data.competition.id as string;
    createdCompetitionIds.push(competitionId);

    await updateCompetitionHandler(
      makeJsonRequest(
        `/api/v1/admin/competitions/${competitionId}`,
        "PATCH",
        trainingAdmin.cookie,
        {
          status: "active",
        }
      ),
      { params: Promise.resolve({ competitionId }) }
    );

    const joinRes = await joinCompetitionHandler(
      makeJsonRequest(`/api/v1/competitions/${competitionId}/join`, "POST", student.cookie),
      { params: Promise.resolve({ slug: competitionId }) }
    );
    expect(joinRes.status).toBe(200);

    const dupJoinRes = await joinCompetitionHandler(
      makeJsonRequest(`/api/v1/competitions/${competitionId}/join`, "POST", student.cookie),
      { params: Promise.resolve({ slug: competitionId }) }
    );
    expect(dupJoinRes.status).toBe(409);

    // 3. Student submits evidence linked to competition
    const subRes = await submitTaskHandler(
      makeJsonRequest(
        `/api/v1/tasks/${taskId}/submissions`,
        "POST",
        student.cookie,
        {
          github_url: "https://github.com/devquest/m4-solution/pull/1",
          competition_id: competitionId,
        },
        { "Idempotency-Key": `sub-${randomUUID()}` }
      ),
      { params: Promise.resolve({ taskId }) }
    );
    expect(subRes.status).toBe(201);
    const submissionId = (await subRes.json()).data.submission.id as string;
    expect(
      (
        await migratorPool.query(`SELECT status FROM public.submissions WHERE id = $1`, [
          submissionId,
        ])
      ).rows[0]!.status
    ).toBe("pending");

    // Unassigned domain_manager cannot read or review submissions outside their managed domains (fail-closed RLS 404 / 403)
    const dmReviewRes = await reviewSubmissionHandler(
      makeJsonRequest(`/api/v1/admin/submissions/${submissionId}/review`, "POST", dmScoped.cookie, {
        decision: "approved",
        feedback_md: "LGTM",
      }),
      { params: Promise.resolve({ submissionId }) }
    );
    expect([403, 404]).toContain(dmReviewRes.status);

    // Evaluator lists pending queue & reviews cleanly
    const queueRes = await listAdminSubmissionsHandler(
      makeJsonRequest("/api/v1/admin/submissions?status=pending", "GET", evaluator.cookie)
    );
    expect(queueRes.status).toBe(200);

    const reviewRes = await reviewSubmissionHandler(
      makeJsonRequest(
        `/api/v1/admin/submissions/${submissionId}/review`,
        "POST",
        evaluator.cookie,
        {
          decision: "approved",
          feedback_md: "Clean implementation and tests.",
        }
      ),
      { params: Promise.resolve({ submissionId }) }
    );
    expect(reviewRes.status).toBe(200);
    expect((await reviewRes.json()).data.xp_awarded).toBe(120);

    // Duplicate review fails with 409 CONFLICT
    const dupReviewRes = await reviewSubmissionHandler(
      makeJsonRequest(
        `/api/v1/admin/submissions/${submissionId}/review`,
        "POST",
        evaluator.cookie,
        {
          decision: "approved",
          feedback_md: "Double approve attempt",
        }
      ),
      { params: Promise.resolve({ submissionId }) }
    );
    expect(dupReviewRes.status).toBe(409);

    // Verify competition score updated for student!
    const compSlug = `m4-comp-${suffix}`;
    const compDetailRes = await getCompetitionHandler(
      makeJsonRequest(`/api/v1/competitions/${compSlug}`, "GET", student.cookie),
      { params: Promise.resolve({ slug: compSlug }) }
    );
    expect(compDetailRes.status).toBe(200);
    const compDetail = (await compDetailRes.json()).data;
    expect(compDetail.standings[0]?.score).toBe(120);

    // 4. Manual XP adjustment idempotency check
    const idemKey = `adj-${randomUUID()}`;
    const adj1 = await adjustXpHandler(
      makeJsonRequest(
        "/api/v1/admin/gamification/xp-adjustments",
        "POST",
        trainingAdmin.cookie,
        {
          user_id: student.id,
          domain_id: domainId,
          xp_delta: 30,
          reason: "Bonus mentorship points",
        },
        { "Idempotency-Key": idemKey }
      )
    );
    expect(adj1.status).toBe(201);
    const adj1Data = (await adj1.json()).data;
    expect(adj1Data.replayed).toBe(false);

    const adj2 = await adjustXpHandler(
      makeJsonRequest(
        "/api/v1/admin/gamification/xp-adjustments",
        "POST",
        trainingAdmin.cookie,
        {
          user_id: student.id,
          domain_id: domainId,
          xp_delta: 30,
          reason: "Bonus mentorship points",
        },
        { "Idempotency-Key": idemKey }
      )
    );
    expect(adj2.status).toBe(200);
    const adj2Data = (await adj2.json()).data;
    expect(adj2Data.replayed).toBe(true);
    expect(adj2Data.user_stats.total_xp).toBe(adj1Data.user_stats.total_xp);
    expect(adj2Data.user_stats.total_xp).toBeGreaterThanOrEqual(150);

    // Analytics overview returns non-zero counts
    const analyticsRes = await getAdminAnalyticsHandler(
      makeJsonRequest("/api/v1/admin/analytics/overview", "GET", trainingAdmin.cookie)
    );
    expect(analyticsRes.status).toBe(200);
    expect((await analyticsRes.json()).data.kpis.window_xp_awarded).toBeGreaterThanOrEqual(120);
  });

  it("delivers targeted announcements respecting opt-outs and runs cron worker jobs idempotently", async () => {
    const trainingAdmin = await createUser("m5-tadmin", ["student", "training_admin"]);
    const optedInStudent = await createUser("m5-optin", ["student"]);
    const optedOutStudent = await createUser("m5-optout", ["student"]);

    // optedOutStudent disables announcements
    const prefRes = await updateNotifPrefsHandler(
      makeJsonRequest("/api/v1/me/notification-preferences", "PATCH", optedOutStudent.cookie, {
        announcements: false,
      })
    );
    expect(prefRes.status).toBe(200);

    // 1. Targeted normal announcement to optedOutStudent -> 0 notifications delivered
    const annSkippedRes = await publishAnnouncementHandler(
      makeJsonRequest("/api/v1/admin/announcements", "POST", trainingAdmin.cookie, {
        title: "Normal Note",
        body_md: "Regular update.",
        target_type: "user",
        target_user_id: optedOutStudent.id,
        priority: "normal",
      })
    );
    expect(annSkippedRes.status).toBe(201);
    const annSkippedData = (await annSkippedRes.json()).data;
    createdAnnouncementIds.push(annSkippedData.announcement.id);
    expect(annSkippedData.recipient_count).toBe(0);

    // 2. Urgent announcement bypasses opt-out
    const annUrgentRes = await publishAnnouncementHandler(
      makeJsonRequest("/api/v1/admin/announcements", "POST", trainingAdmin.cookie, {
        title: "Urgent Security Notice",
        body_md: "Immediate check required.",
        target_type: "user",
        target_user_id: optedOutStudent.id,
        priority: "urgent",
      })
    );
    const annUrgentData = (await annUrgentRes.json()).data;
    createdAnnouncementIds.push(annUrgentData.announcement.id);
    expect(annUrgentData.recipient_count).toBe(1);

    // 3. Student reads notifications & marks single + all read
    const annInRes = await publishAnnouncementHandler(
      makeJsonRequest("/api/v1/admin/announcements", "POST", trainingAdmin.cookie, {
        title: "Welcome Note",
        body_md: "Hello optedIn student.",
        target_type: "user",
        target_user_id: optedInStudent.id,
        priority: "normal",
      })
    );
    createdAnnouncementIds.push((await annInRes.json()).data.announcement.id);

    const listRes = await listNotificationsHandler(
      makeJsonRequest("/api/v1/notifications?unread_only=true", "GET", optedInStudent.cookie)
    );
    const listData = (await listRes.json()).data;
    expect(listData.unread_count).toBeGreaterThanOrEqual(1);
    const notifId = listData.items[0]!.id as string;

    const readOneRes = await readNotificationHandler(
      makeJsonRequest(`/api/v1/notifications/${notifId}/read`, "POST", optedInStudent.cookie),
      { params: Promise.resolve({ notificationId: notifId }) }
    );
    expect(readOneRes.status).toBe(200);

    const readAllRes = await readAllNotificationsHandler(
      makeJsonRequest("/api/v1/notifications/read-all", "POST", optedOutStudent.cookie)
    );
    expect(readAllRes.status).toBe(200);

    // 4. Worker functions: weekly XP reset + competition ending-soon alerts deduplicated
    await migratorPool.query(`UPDATE public.user_stats SET weekly_xp = 250 WHERE user_id = $1`, [
      optedInStudent.id,
    ]);
    const resetCount = await runWeeklyXpReset(migratorPool);
    expect(resetCount).toBeGreaterThanOrEqual(1);
    const afterReset = await migratorPool.query<{ weekly_xp: number }>(
      `SELECT weekly_xp FROM public.user_stats WHERE user_id = $1`,
      [optedInStudent.id]
    );
    expect(afterReset.rows[0]!.weekly_xp).toBe(0);

    // Create competition ending in 2 hours + join optedInStudent to test 24h alert dedup
    const compSoonRes = await migratorPool.query<{ id: string }>(
      `INSERT INTO public.competitions (slug, title, starts_at, ends_at, status, created_by)
       VALUES ($1, 'Ending Soon Sprint', now() - interval '1 hour', now() + interval '2 hours', 'active', $2)
       RETURNING id`,
      [`ending-soon-${randomUUID().slice(0, 8)}`, trainingAdmin.id]
    );
    const compSoonId = compSoonRes.rows[0]!.id;
    createdCompetitionIds.push(compSoonId);
    await migratorPool.query(
      `INSERT INTO public.competition_participants (competition_id, user_id) VALUES ($1, $2)`,
      [compSoonId, optedInStudent.id]
    );

    const sync1 = await runCompetitionSyncAndAlerts(migratorPool);
    expect(sync1.alerts_sent).toBeGreaterThanOrEqual(1);
    const sync2 = await runCompetitionSyncAndAlerts(migratorPool);
    expect(sync2.alerts_sent).toBe(0); // deduplicated!
  });
  it("lets admins set student passwords, revokes sessions and blocks privilege escalation", async () => {
    const admin = await createUser("password-admin", ["training_admin"]);
    const student = await createUser("password-student");
    const otherStaff = await createUser("password-staff", ["super_admin"]);
    const change = (cookie: string, target: string, password = "NewStudentPassword123!") =>
      setPasswordHandler(
        makeJsonRequest(`/api/v1/admin/students/${target}/password`, "POST", cookie, {
          password,
          reason: "Student requested assistance",
        }),
        { params: Promise.resolve({ studentId: target }) }
      );
    expect((await change(student.cookie, admin.id)).status).toBe(403);
    expect((await change(admin.cookie, otherStaff.id)).status).toBe(403);
    expect((await change(admin.cookie, student.id, "short")).status).toBe(400);
    expect((await change(admin.cookie, student.id)).status).toBe(200);
    const sessions = await authPool.query("SELECT id FROM auth.sessions WHERE user_id=$1", [
      student.id,
    ]);
    expect(sessions.rowCount).toBe(0);
    const login = async (password: string) =>
      auth.handler(
        makeJsonRequest("/api/auth/sign-in/email", "POST", "", { email: student.email, password })
      );
    expect((await login("Password123!")).status).toBe(401);
    expect((await login("NewStudentPassword123!")).status).toBe(200);
    const audit = await migratorPool.query(
      "SELECT * FROM public.admin_audit_logs WHERE entity_id=$1 AND action='student.password_changed'",
      [student.id]
    );
    expect(audit.rowCount).toBe(1);
    expect(JSON.stringify(audit.rows)).not.toContain("NewStudentPassword123!");
    expect(JSON.stringify(audit.rows)).not.toContain("password_hash");
    const reset = await auth.handler(
      makeJsonRequest("/api/auth/request-password-reset", "POST", "", { email: student.email })
    );
    expect(reset.status).toBe(404);
  });

  it("leases emails exclusively across workers and rejects stale acknowledgements", async () => {
    const admin = await createUser("queue-admin", ["training_admin"]);
    const response = await createStudentHandler(
      makeJsonRequest("/api/v1/admin/students", "POST", admin.cookie, {
        email: `queue-${randomUUID()}@test.dev`,
        full_name: "Queued Student",
      })
    );
    expect(response.status).toBe(201);
    const profile = (await response.json()).data.student;
    createdUserIds.push(profile.id);
    await migratorPool.query(
      "UPDATE public.email_outbox SET available_at=now() - interval '1 day' WHERE user_id=$1",
      [profile.id]
    );
    const [first, second] = await Promise.all([
      migratorPool.query("SELECT * FROM public.claim_emails(20)"),
      migratorPool.query("SELECT * FROM public.claim_emails(20)"),
    ]);
    const ids = first.rows.map((row) => row.id);
    expect(second.rows.every((row) => !ids.includes(row.id))).toBe(true);
    const outbox = await migratorPool.query("SELECT * FROM public.email_outbox WHERE user_id=$1", [
      profile.id,
    ]);
    const job = outbox.rows[0];
    expect(job.attempts).toBe(1);
    await migratorPool.query("SELECT public.finish_email($1,$2,true)", [job.id, randomUUID()]);
    expect(
      (await migratorPool.query("SELECT sent_at FROM public.email_outbox WHERE id=$1", [job.id]))
        .rows[0].sent_at
    ).toBeNull();
    await migratorPool.query("SELECT public.finish_email($1,$2,true)", [job.id, job.lease_token]);
    expect(
      (await migratorPool.query("SELECT sent_at FROM public.email_outbox WHERE id=$1", [job.id]))
        .rows[0].sent_at
    ).not.toBeNull();
  });
});
