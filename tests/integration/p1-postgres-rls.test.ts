// @vitest-environment node
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkDbHealth, withEmptyContext, withUserContext } from "@/lib/db";
import {
  getMeContext,
  requireActiveUser,
  updateMyNotificationPreferences,
  updateMyProfile,
} from "@/modules/iam";
import type { AppRole } from "@/modules/iam";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const REQUIRE_DB_TESTS = process.env.REQUIRE_DB_TESTS === "true";
const TEST_AUTH_DATABASE_URL =
  process.env.TEST_AUTH_DATABASE_URL ??
  "postgres://auth_service:devquest_auth_local@127.0.0.1:5432/devquest_test";
const TEST_MIGRATOR_DATABASE_URL =
  process.env.TEST_MIGRATOR_DATABASE_URL ??
  "postgres://app_migrator:devquest_migrator_local@127.0.0.1:5432/devquest_test";

if (REQUIRE_DB_TESTS && !TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required when REQUIRE_DB_TESTS=true.");
}

const describeIfDb = TEST_DATABASE_URL ? describe : describe.skip;

describeIfDb("P1 Self-Hosted PostgreSQL & RLS Security Integration", () => {
  let appPool: Pool;
  let authPool: Pool;
  let migratorPool: Pool;

  const studentAId = randomUUID();
  const studentBId = randomUUID();
  const suspendedUserId = randomUUID();
  const deactivatedUserId = randomUUID();
  const trainingAdminId = randomUUID();
  const superAdminId = randomUUID();
  const eventManagerId = randomUUID();
  const cohortAlphaId = randomUUID();
  const cohortBetaId = randomUUID();

  const createdUserIds = [
    studentAId,
    studentBId,
    suspendedUserId,
    deactivatedUserId,
    trainingAdminId,
    superAdminId,
    eventManagerId,
  ];

  async function seedUser(id: string, email: string, fullName: string) {
    await authPool.query(
      `INSERT INTO auth.users (id, email, email_verified, name)
       VALUES ($1, $2, true, $3)`,
      [id, email, fullName]
    );
    await authPool.query(`SELECT public.provision_new_user($1, $2, $3)`, [id, email, fullName]);
  }

  beforeAll(async () => {
    appPool = new Pool({ connectionString: TEST_DATABASE_URL, max: 5 });
    authPool = new Pool({ connectionString: TEST_AUTH_DATABASE_URL, max: 2 });
    migratorPool = new Pool({ connectionString: TEST_MIGRATOR_DATABASE_URL, max: 2 });

    await seedUser(studentAId, `student-a-${studentAId}@test.dev`, "Student A");
    await seedUser(studentBId, `student-b-${studentBId}@test.dev`, "Student B");
    await seedUser(suspendedUserId, `suspended-${suspendedUserId}@test.dev`, "Suspended User");
    await seedUser(
      deactivatedUserId,
      `deactivated-${deactivatedUserId}@test.dev`,
      "Deactivated User"
    );
    await seedUser(trainingAdminId, `tadmin-${trainingAdminId}@test.dev`, "Training Admin");
    await seedUser(superAdminId, `sadmin-${superAdminId}@test.dev`, "Super Admin");
    await seedUser(eventManagerId, `emanager-${eventManagerId}@test.dev`, "Event Manager");

    await migratorPool.query(`UPDATE public.profiles SET status = 'suspended' WHERE id = $1`, [
      suspendedUserId,
    ]);
    await migratorPool.query(`UPDATE public.profiles SET status = 'deactivated' WHERE id = $1`, [
      deactivatedUserId,
    ]);

    await migratorPool.query(
      `INSERT INTO public.user_roles (user_id, role, granted_by)
       VALUES ($1, 'training_admin', $2), ($2, 'super_admin', $2), ($3, 'event_manager', $2)
       ON CONFLICT DO NOTHING`,
      [trainingAdminId, superAdminId, eventManagerId]
    );

    await migratorPool.query(
      `INSERT INTO public.cohorts (id, name, slug, created_by)
       VALUES ($1, 'Alpha Cohort', $2, $4), ($3, 'Beta Cohort', $5, $4)`,
      [
        cohortAlphaId,
        `alpha-${cohortAlphaId.slice(0, 8)}`,
        cohortBetaId,
        superAdminId,
        `beta-${cohortBetaId.slice(0, 8)}`,
      ]
    );
    await migratorPool.query(
      `INSERT INTO public.cohort_members (cohort_id, user_id) VALUES ($1, $2), ($3, $4)`,
      [cohortAlphaId, studentAId, cohortBetaId, studentBId]
    );
  });

  afterAll(async () => {
    if (migratorPool) {
      await migratorPool.query(`DELETE FROM public.cohorts WHERE id = ANY($1::uuid[])`, [
        [cohortAlphaId, cohortBetaId],
      ]);
      await migratorPool.query(`DELETE FROM auth.users WHERE id = ANY($1::uuid[])`, [
        createdUserIds,
      ]);
      await migratorPool.end();
    }
    if (authPool) await authPool.end();
    if (appPool) await appPool.end();
  });

  it("verifies database health and least-privilege role posture (NOBYPASSRLS)", async () => {
    expect(await checkDbHealth(appPool)).toBe(true);

    const roleCheck = await migratorPool.query<{
      rolname: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    }>(
      `SELECT rolname, rolsuper, rolbypassrls
       FROM pg_roles
       WHERE rolname IN ('app_user', 'auth_service', 'app_migrator')
       ORDER BY rolname`
    );

    expect(roleCheck.rows).toEqual([
      { rolname: "app_migrator", rolsuper: false, rolbypassrls: false },
      { rolname: "app_user", rolsuper: false, rolbypassrls: false },
      { rolname: "auth_service", rolsuper: false, rolbypassrls: false },
    ]);

    // app_user cannot read auth.users
    await expect(appPool.query(`SELECT id FROM auth.users LIMIT 1`)).rejects.toThrow();

    // auth_service cannot read non-auth profile columns (e.g. email) or mutate public.profiles / public.user_roles
    await expect(authPool.query(`SELECT email FROM public.profiles LIMIT 1`)).rejects.toThrow();
    await expect(authPool.query(`UPDATE public.profiles SET bio = 'x'`)).rejects.toThrow();
    await expect(authPool.query(`SELECT id FROM public.user_roles LIMIT 1`)).rejects.toThrow();
  });

  it("fails closed when app.current_user_id is unset or empty", async () => {
    const result = await withEmptyContext(async (client) => {
      const profiles = await client.query(`SELECT id FROM public.profiles`);
      const roles = await client.query(`SELECT id FROM public.user_roles`);
      const cohorts = await client.query(`SELECT id FROM public.cohorts`);
      const prefs = await client.query(`SELECT user_id FROM public.notification_preferences`);
      const logs = await client.query(`SELECT id FROM public.admin_audit_logs`);
      return {
        profiles: profiles.rowCount,
        roles: roles.rowCount,
        cohorts: cohorts.rowCount,
        prefs: prefs.rowCount,
        logs: logs.rowCount,
      };
    }, appPool);

    expect(result).toEqual({
      profiles: 0,
      roles: 0,
      cohorts: 0,
      prefs: 0,
      logs: 0,
    });
  });

  it("rolls back failed transactions and prevents identity leakage on pooled connections", async () => {
    // Use a max-1 pool to force connection reuse across sequential calls
    const singlePool = new Pool({ connectionString: TEST_DATABASE_URL, max: 1 });
    try {
      await expect(
        withUserContext(
          studentAId,
          async (client) => {
            await client.query(`UPDATE public.profiles SET bio = 'should rollback' WHERE id = $1`, [
              studentAId,
            ]);
            throw new Error("Simulated failure");
          },
          singlePool
        )
      ).rejects.toThrow("Simulated failure");

      // Next call on the exact same physical connection without user context must see 0 rows
      const leakedRows = await withEmptyContext(async (client) => {
        const res = await client.query(`SELECT id FROM public.profiles`);
        return res.rowCount;
      }, singlePool);
      expect(leakedRows).toBe(0);

      // Verify bio was rolled back
      const me = await getMeContext(studentAId, singlePool);
      expect(me.profile.bio).toBeNull();
    } finally {
      await singlePool.end();
    }
  });

  it("isolates concurrent withUserContext transactions for different users", async () => {
    const [ctxA, ctxB] = await Promise.all([
      getMeContext(studentAId, appPool),
      getMeContext(studentBId, appPool),
    ]);

    expect(ctxA.profile.id).toBe(studentAId);
    expect(ctxB.profile.id).toBe(studentBId);
    expect(ctxA.roles).toEqual(["student"]);
    expect(ctxB.roles).toEqual(["student"]);
  });

  it("provision_new_user assigns student role only and is idempotent", async () => {
    await authPool.query(`SELECT public.provision_new_user($1, $2, $3)`, [
      studentAId,
      `student-a-${studentAId}@test.dev`,
      "Student A",
    ]);

    const roles = await migratorPool.query<{ role: AppRole }>(
      `SELECT role FROM public.user_roles WHERE user_id = $1`,
      [studentAId]
    );
    expect(roles.rows.map((r) => r.role)).toEqual(["student"]);
  });

  it("supports all 6 roles in app_role enum and blocks suspended/deactivated accounts", async () => {
    const enumRes = await migratorPool.query<{ enumlabel: string }>(
      `SELECT e.enumlabel
       FROM pg_enum e
       JOIN pg_type t ON e.enumtypid = t.oid
       WHERE t.typname = 'app_role'
       ORDER BY e.enumsortorder`
    );
    expect(enumRes.rows.map((r) => r.enumlabel)).toEqual([
      "student",
      "evaluator",
      "domain_manager",
      "event_manager",
      "training_admin",
      "super_admin",
    ]);

    await expect(requireActiveUser(suspendedUserId, appPool)).rejects.toMatchObject({
      code: "ACCOUNT_INACTIVE",
    });
    await expect(requireActiveUser(deactivatedUserId, appPool)).rejects.toMatchObject({
      code: "ACCOUNT_INACTIVE",
    });

    // Suspended user also fails RLS is_active_user() for updates
    const updateCount = await withUserContext(
      suspendedUserId,
      async (client) => {
        const res = await client.query(`UPDATE public.profiles SET bio = 'hacked' WHERE id = $1`, [
          suspendedUserId,
        ]);
        return res.rowCount;
      },
      appPool
    );
    expect(updateCount).toBe(0);
  });

  it("prevents RBAC privilege escalation while allowing authorized admin grants", async () => {
    // Student cannot self-assign super_admin or evaluator
    await expect(
      withUserContext(
        studentAId,
        (client) =>
          client.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'super_admin')`, [
            studentAId,
          ]),
        appPool
      )
    ).rejects.toThrow();

    // Training admin cannot grant super_admin
    await expect(
      withUserContext(
        trainingAdminId,
        (client) =>
          client.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'super_admin')`, [
            studentAId,
          ]),
        appPool
      )
    ).rejects.toThrow();

    // Training admin CAN grant evaluator, and super_admin CAN grant/revoke roles
    await withUserContext(
      trainingAdminId,
      (client) =>
        client.query(
          `INSERT INTO public.user_roles (user_id, role, granted_by) VALUES ($1, 'evaluator', $2)`,
          [studentAId, trainingAdminId]
        ),
      appPool
    );

    const updated = await getMeContext(studentAId, appPool);
    expect(updated.roles.sort()).toEqual(["evaluator", "student"]);

    // Clean up granted evaluator role as super_admin
    await withUserContext(
      superAdminId,
      (client) =>
        client.query(`DELETE FROM public.user_roles WHERE user_id = $1 AND role = 'evaluator'`, [
          studentAId,
        ]),
      appPool
    );
  });

  it("enforces column-level profile protection, cross-user isolation, cohort boundaries, and append-only audit logs", async () => {
    // Column-level protection: app_user cannot update status, email, or onboarding_completed_at
    await expect(
      withUserContext(
        studentAId,
        (client) =>
          client.query(`UPDATE public.profiles SET status = 'suspended' WHERE id = $1`, [
            studentAId,
          ]),
        appPool
      )
    ).rejects.toThrow();

    await expect(
      withUserContext(
        studentAId,
        (client) =>
          client.query(`UPDATE public.profiles SET onboarding_completed_at = now() WHERE id = $1`, [
            studentAId,
          ]),
        appPool
      )
    ).rejects.toThrow();

    // Allowed self-profile and notification preference updates succeed
    const updatedProfile = await updateMyProfile(
      studentAId,
      { full_name: "Student A Updated", bio: "P1 tested" },
      appPool
    );
    expect(updatedProfile.full_name).toBe("Student A Updated");
    expect(updatedProfile.bio).toBe("P1 tested");

    const updatedPrefs = await updateMyNotificationPreferences(
      studentAId,
      { in_app_enabled: false },
      appPool
    );
    expect(updatedPrefs.in_app_enabled).toBe(false);

    // Cross-user isolation: Student A cannot see Student B's profile
    const visibleProfiles = await withUserContext(
      studentAId,
      async (client) => {
        const res = await client.query<{ id: string }>(`SELECT id FROM public.profiles`);
        return res.rows.map((r) => r.id);
      },
      appPool
    );
    expect(visibleProfiles).toEqual([studentAId]);

    // Cohort boundary: Student A sees only Alpha cohort; Event Manager sees both
    const studentCohorts = await withUserContext(
      studentAId,
      async (client) => {
        const res = await client.query<{ id: string }>(`SELECT id FROM public.cohorts`);
        return res.rows.map((r) => r.id);
      },
      appPool
    );
    expect(studentCohorts).toEqual([cohortAlphaId]);

    const eventMgrCohorts = await withUserContext(
      eventManagerId,
      async (client) => {
        const res = await client.query<{ id: string }>(`SELECT id FROM public.cohorts`);
        return res.rows.map((r) => r.id);
      },
      appPool
    );
    expect(eventMgrCohorts).toContain(cohortAlphaId);
    expect(eventMgrCohorts).toContain(cohortBetaId);

    // Append-only admin_audit_logs: record_audit_log succeeds, UPDATE/DELETE rejected
    const auditId = await withUserContext(
      superAdminId,
      async (client) => {
        const res = await client.query<{ id: string }>(
          `SELECT public.record_audit_log('super_admin', 'p1.test', 'profile', $1, NULL, '{"ok":true}'::jsonb, 'req-1') AS id`,
          [studentAId]
        );
        return res.rows[0]?.id;
      },
      appPool
    );
    expect(auditId).toBeTruthy();

    await expect(
      withUserContext(
        superAdminId,
        (client) =>
          client.query(`UPDATE public.admin_audit_logs SET action = 'tampered' WHERE id = $1`, [
            auditId,
          ]),
        appPool
      )
    ).rejects.toThrow();

    await expect(
      withUserContext(
        superAdminId,
        (client) => client.query(`DELETE FROM public.admin_audit_logs WHERE id = $1`, [auditId]),
        appPool
      )
    ).rejects.toThrow();
  });

  it("handles duplicate username conflicts (23505) and enforces training_admin cohort CRUD policies", async () => {
    const sharedUsername = `uniq_${studentAId.slice(0, 8)}`;
    const updatedA = await updateMyProfile(studentAId, { username: sharedUsername }, appPool);
    expect(updatedA.username).toBe(sharedUsername);

    await expect(
      updateMyProfile(studentBId, { username: sharedUsername }, appPool)
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Student cannot create, update, or delete cohorts
    await expect(
      withUserContext(
        studentAId,
        (client) =>
          client.query(
            `INSERT INTO public.cohorts (name, slug) VALUES ('Unauthorized', 'unauth-cohort')`
          ),
        appPool
      )
    ).rejects.toThrow();

    // Training admin can create, read, update, and delete cohorts + manage cohort_members
    const adminCohortId = randomUUID();
    await withUserContext(
      trainingAdminId,
      async (client) => {
        await client.query(
          `INSERT INTO public.cohorts (id, name, slug, created_by) VALUES ($1, 'Admin Cohort', $2, $3)`,
          [adminCohortId, `admin-${adminCohortId.slice(0, 8)}`, trainingAdminId]
        );
        await client.query(
          `INSERT INTO public.cohort_members (cohort_id, user_id) VALUES ($1, $2)`,
          [adminCohortId, studentAId]
        );
        const upd = await client.query(
          `UPDATE public.cohorts SET name = 'Admin Cohort Updated' WHERE id = $1 RETURNING name`,
          [adminCohortId]
        );
        expect(upd.rows[0]?.name).toBe("Admin Cohort Updated");

        await client.query(
          `DELETE FROM public.cohort_members WHERE cohort_id = $1 AND user_id = $2`,
          [adminCohortId, studentAId]
        );
        const del = await client.query(`DELETE FROM public.cohorts WHERE id = $1`, [adminCohortId]);
        expect(del.rowCount).toBe(1);
      },
      appPool
    );
  });
});
