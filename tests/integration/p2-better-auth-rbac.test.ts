// @vitest-environment node
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as getMeHandler, PATCH as patchMeHandler } from "@/app/api/v1/me/route";
import { PATCH as patchPrefsHandler } from "@/app/api/v1/me/notification-preferences/route";
import {
  closeAuthDbPool,
  createAuth,
  createAuthDbPool,
  resetAuthSingleton,
  type AuthInstance,
} from "@/lib/auth";
import { closeDbPool } from "@/lib/db";
import { requireRole, type AppRole } from "@/modules/iam";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const REQUIRE_DB_TESTS = process.env.REQUIRE_DB_TESTS === "true";
const TEST_AUTH_DATABASE_URL =
  process.env.TEST_AUTH_DATABASE_URL ??
  "postgres://auth_service:devquest_auth_local@127.0.0.1:5433/devquest_test";
const TEST_MIGRATOR_DATABASE_URL =
  process.env.TEST_MIGRATOR_DATABASE_URL ??
  "postgres://app_migrator:devquest_migrator_local@127.0.0.1:5433/devquest_test";
const TEST_AUTH_SECRET = "devquest-p2-integration-test-secret-key-min-32-chars";

if (REQUIRE_DB_TESTS && !TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required when REQUIRE_DB_TESTS=true.");
}

const describeIfDb = TEST_DATABASE_URL ? describe : describe.skip;

function extractCookiePairs(res: Response): Map<string, string> {
  const cookies = new Map<string, string>();
  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie")!]
        : [];

  for (const raw of setCookies) {
    const firstPart = raw.split(";")[0]?.trim();
    if (!firstPart) continue;
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx === -1) continue;
    const name = firstPart.slice(0, eqIdx);
    const val = firstPart.slice(eqIdx + 1);
    cookies.set(name, val);
  }
  return cookies;
}

function formatCookieHeader(cookies: Map<string, string>): string {
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

describeIfDb("P2 Better Auth, Identity, RBAC & Route Security Integration", () => {
  let authPool: Pool;
  let migratorPool: Pool;
  let auth: AuthInstance;

  const createdEmails: string[] = [];
  const sentResetTokens = new Map<string, { token: string; url: string }>();

  const prevEnv: Record<string, string | undefined> = {};

  function trackEmail(prefix: string): string {
    const email = `${prefix}-${randomUUID()}@test.dev`;
    createdEmails.push(email);
    return email;
  }

  beforeAll(async () => {
    prevEnv.DATABASE_URL = process.env.DATABASE_URL;
    prevEnv.AUTH_DATABASE_URL = process.env.AUTH_DATABASE_URL;
    prevEnv.AUTH_SECRET = process.env.AUTH_SECRET;
    prevEnv.NEXT_PUBLIC_APP_URL = process.env.NEXT_PUBLIC_APP_URL;
    prevEnv.GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID;
    prevEnv.GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET;

    process.env.DATABASE_URL = TEST_DATABASE_URL;
    process.env.AUTH_DATABASE_URL = TEST_AUTH_DATABASE_URL;
    process.env.AUTH_SECRET = TEST_AUTH_SECRET;
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.GITHUB_CLIENT_ID = "test-gh-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-gh-client-secret";

    await closeDbPool();
    await closeAuthDbPool();
    resetAuthSingleton();

    authPool = createAuthDbPool(TEST_AUTH_DATABASE_URL, 5);
    migratorPool = new Pool({ connectionString: TEST_MIGRATOR_DATABASE_URL, max: 3 });

    auth = createAuth({
      pool: authPool,
      secret: TEST_AUTH_SECRET,
      baseURL: "http://localhost:3000",
      trustedOrigins: ["http://localhost:3000"],
      github: { clientId: "test-gh-client-id", clientSecret: "test-gh-client-secret" },
      rateLimitEnabled: false,
      includeNextCookiesPlugin: false,
      sendResetPassword: async ({ user, url, token }) => {
        sentResetTokens.set(user.email, { token, url });
      },
    });
  });

  afterAll(async () => {
    if (migratorPool && createdEmails.length > 0) {
      await migratorPool.query(`DELETE FROM auth.users WHERE email = ANY($1::text[])`, [
        createdEmails,
      ]);
      await migratorPool.query(`DELETE FROM auth.rate_limits WHERE key LIKE '%198.51.100.%'`);
    }

    await closeDbPool();
    await closeAuthDbPool();
    resetAuthSingleton();

    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }

    await authPool?.end();
    await migratorPool?.end();
  });

  it("registers a student via email/password, provisions profile/role/prefs, and ignores client role escalation", async () => {
    const email = trackEmail("p2-reg");
    const res = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: "Ada Lovelace",
          email,
          password: "SecurePassword123!",
          role: "super_admin",
          roles: ["super_admin", "training_admin"],
        }),
      })
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    const userId = body.user.id as string;

    const cookies = extractCookiePairs(res);
    const sessionToken = cookies.get("better-auth.session_token");
    expect(sessionToken).toBeTruthy();

    const setCookieRaw = res.headers.get("set-cookie") ?? "";
    expect(setCookieRaw).toContain("better-auth.session_token=");
    expect(setCookieRaw).toContain("HttpOnly");
    expect(setCookieRaw).toContain("SameSite=Lax");
    expect(setCookieRaw).toContain("Path=/");

    // Password must be hashed in auth.accounts (never plaintext)
    const acctRes = await migratorPool.query<{ password: string }>(
      `SELECT password FROM auth.accounts WHERE user_id = $1 AND provider_id = 'credential'`,
      [userId]
    );
    expect(acctRes.rows[0]?.password).toBeTruthy();
    expect(acctRes.rows[0]?.password).not.toBe("SecurePassword123!");

    // Provisioned profile + notification_preferences + student-only role
    const profileRes = await migratorPool.query<{ status: string; full_name: string }>(
      `SELECT status, full_name FROM public.profiles WHERE id = $1`,
      [userId]
    );
    expect(profileRes.rows[0]).toEqual({ status: "active", full_name: "Ada Lovelace" });

    const roleRes = await migratorPool.query<{ role: AppRole }>(
      `SELECT role FROM public.user_roles WHERE user_id = $1`,
      [userId]
    );
    expect(roleRes.rows.map((r) => r.role)).toEqual(["student"]);
  });

  it("enforces Secure cookie attribute in HTTPS production while preserving better-auth.session_token name", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    vi.stubEnv("NODE_ENV", "production");
    try {
      const prodAuth = createAuth({
        pool: authPool,
        secret: TEST_AUTH_SECRET,
        baseURL: "https://devquest.example.com",
        trustedOrigins: ["https://devquest.example.com"],
        github: null,
        rateLimitEnabled: false,
        includeNextCookiesPlugin: false,
      });

      const email = trackEmail("p2-prod-cookie");
      const res = await prodAuth.handler(
        new Request("https://devquest.example.com/api/auth/sign-up/email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://devquest.example.com",
          },
          body: JSON.stringify({
            name: "Prod Cookie User",
            email,
            password: "SecurePassword123!",
          }),
        })
      );

      expect(res.status).toBe(200);
      const setCookieRaw = res.headers.get("set-cookie") ?? "";
      expect(setCookieRaw).toContain("better-auth.session_token=");
      expect(setCookieRaw).not.toContain("__Secure-better-auth.session_token=");
      expect(setCookieRaw).toContain("Secure");
      expect(setCookieRaw).toContain("HttpOnly");
      expect(setCookieRaw).toContain("SameSite=Lax");
    } finally {
      vi.unstubAllEnvs();
      if (prevNodeEnv !== undefined) {
        vi.stubEnv("NODE_ENV", prevNodeEnv);
      }
    }
  });

  it("supports login, get-session, and logout with DB session deletion", async () => {
    const email = trackEmail("p2-login");
    await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Login User", email, password: "LoginPass123!" }),
      })
    );

    const signInRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, password: "LoginPass123!" }),
      })
    );
    expect(signInRes.status).toBe(200);

    const cookieHeader = formatCookieHeader(extractCookiePairs(signInRes));
    expect(cookieHeader).toContain("better-auth.session_token=");

    const sessionRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/get-session", {
        method: "GET",
        headers: { cookie: cookieHeader },
      })
    );
    expect(sessionRes.status).toBe(200);
    const sessionJson = await sessionRes.json();
    expect(sessionJson?.user?.email).toBe(email);

    const signOutRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-out", {
        method: "POST",
        headers: {
          cookie: cookieHeader,
          Origin: "http://localhost:3000",
        },
      })
    );
    expect(signOutRes.status).toBe(200);

    const afterLogoutRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/get-session", {
        method: "GET",
        headers: { cookie: cookieHeader },
      })
    );
    expect(await afterLogoutRes.json()).toBeNull();
  });

  it("supports password reset without account enumeration and revokes prior sessions", async () => {
    const email = trackEmail("p2-reset");
    const signUpRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Reset User", email, password: "OldPassword123!" }),
      })
    );
    const oldCookie = formatCookieHeader(extractCookiePairs(signUpRes));

    const existingResetReq = await auth.handler(
      new Request("http://localhost:3000/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, redirectTo: "/forgot-password" }),
      })
    );
    const missingResetReq = await auth.handler(
      new Request("http://localhost:3000/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({
          email: `nonexistent-${randomUUID()}@test.dev`,
          redirectTo: "/forgot-password",
        }),
      })
    );

    expect(existingResetReq.status).toBe(200);
    expect(missingResetReq.status).toBe(200);
    expect(await existingResetReq.json()).toEqual(await missingResetReq.json());

    const captured = sentResetTokens.get(email);
    expect(captured?.token).toBeTruthy();

    const resetRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({
          newPassword: "NewPassword456!",
          token: captured!.token,
        }),
      })
    );
    expect(resetRes.status).toBe(200);

    // Prior session must be revoked on password reset
    const oldSessionCheck = await auth.handler(
      new Request("http://localhost:3000/api/auth/get-session", {
        method: "GET",
        headers: { cookie: oldCookie },
      })
    );
    expect(await oldSessionCheck.json()).toBeNull();

    // Old password rejected, new password succeeds
    const oldPwLogin = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, password: "OldPassword123!" }),
      })
    );
    expect(oldPwLogin.status).toBe(401);

    const newPwLogin = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, password: "NewPassword456!" }),
      })
    );
    expect(newPwLogin.status).toBe(200);
  });

  it("activates invited users on /invite password setup while refusing to reactivate suspended accounts", async () => {
    const invitedEmail = trackEmail("p2-invited");
    const invitedId = randomUUID();

    await migratorPool.query(
      `INSERT INTO auth.users (id, email, email_verified, name) VALUES ($1, $2, true, 'Invited Student')`,
      [invitedId, invitedEmail]
    );
    await migratorPool.query(`SELECT public.provision_new_user($1, $2, 'Invited Student')`, [
      invitedId,
      invitedEmail,
    ]);
    await migratorPool.query(`UPDATE public.profiles SET status = 'invited' WHERE id = $1`, [
      invitedId,
    ]);

    const reqReset = await auth.handler(
      new Request("http://localhost:3000/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email: invitedEmail, redirectTo: "/invite" }),
      })
    );
    expect(reqReset.status).toBe(200);

    const token = sentResetTokens.get(invitedEmail)?.token;
    expect(token).toBeTruthy();

    const activateRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ newPassword: "InvitedUserPass123!", token }),
      })
    );
    expect(activateRes.status).toBe(200);

    const statusRes = await migratorPool.query<{ status: string }>(
      `SELECT status FROM public.profiles WHERE id = $1`,
      [invitedId]
    );
    expect(statusRes.rows[0]?.status).toBe("active");

    // Suspended users must never be reactivated by activate_invited_user()
    await migratorPool.query(`UPDATE public.profiles SET status = 'suspended' WHERE id = $1`, [
      invitedId,
    ]);
    const reactivateAttempt = await authPool.query<{ activated: boolean }>(
      `SELECT public.activate_invited_user($1) AS activated`,
      [invitedId]
    );
    expect(reactivateAttempt.rows[0]?.activated).toBe(false);
    const stillSuspended = await migratorPool.query<{ status: string }>(
      `SELECT status FROM public.profiles WHERE id = $1`,
      [invitedId]
    );
    expect(stillSuspended.rows[0]?.status).toBe("suspended");
  });

  it("handles GitHub OAuth callback provisioning with student-only role regardless of OAuth metadata", async () => {
    const ghEmail = trackEmail("p2-github");

    const startRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ provider: "github", callbackURL: "/dashboard" }),
      })
    );
    expect(startRes.status).toBe(200);
    const startJson = await startRes.json();
    const authUrl = new URL(startJson.url as string);
    const state = authUrl.searchParams.get("state");
    expect(state).toBeTruthy();

    const oauthStateCookie = formatCookieHeader(extractCookiePairs(startRes));
    expect(oauthStateCookie).toBeTruthy();

    const originalFetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.startsWith("https://github.com/login/oauth/access_token")) {
          return new Response(
            JSON.stringify({
              access_token: "gho_mock_access_token",
              token_type: "bearer",
              scope: "read:user,user:email",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url === "https://api.github.com/user") {
          return new Response(
            JSON.stringify({
              id: 987654321,
              login: "octocat-devquest",
              name: "Octo Student",
              email: ghEmail,
              avatar_url: "https://avatars.githubusercontent.com/u/987654321",
              site_admin: true,
              role: "super_admin",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url === "https://api.github.com/user/emails") {
          return new Response(JSON.stringify([{ email: ghEmail, primary: true, verified: true }]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return originalFetch(input);
      })
    );

    try {
      const callbackRes = await auth.handler(
        new Request(
          `http://localhost:3000/api/auth/callback/github?code=gh_mock_code&state=${encodeURIComponent(state!)}`,
          {
            method: "GET",
            headers: { cookie: oauthStateCookie },
          }
        )
      );

      expect(callbackRes.status).toBe(302);
      expect(callbackRes.headers.get("location")).toBe("/dashboard");

      const callbackCookies = extractCookiePairs(callbackRes);
      expect(callbackCookies.get("better-auth.session_token")).toBeTruthy();

      const dbUser = await migratorPool.query<{ id: string }>(
        `SELECT id FROM auth.users WHERE email = $1`,
        [ghEmail]
      );
      const ghUserId = dbUser.rows[0]?.id;
      expect(ghUserId).toBeTruthy();

      const roles = await migratorPool.query<{ role: AppRole }>(
        `SELECT role FROM public.user_roles WHERE user_id = $1`,
        [ghUserId]
      );
      expect(roles.rows.map((r) => r.role)).toEqual(["student"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("immediately revokes sessions on suspension/deactivation and rejects protected API and login attempts", async () => {
    const email = trackEmail("p2-suspend");
    const signUpRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Suspended Target", email, password: "Password123!" }),
      })
    );
    const { user } = await signUpRes.json();
    const userId = user.id as string;
    const cookieHeader = formatCookieHeader(extractCookiePairs(signUpRes));

    // Active user succeeds on GET /api/v1/me
    const activeMeRes = await getMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "GET",
        headers: { cookie: cookieHeader },
      })
    );
    expect(activeMeRes.status).toBe(200);

    // Suspend user -> DB trigger immediately deletes auth.sessions
    await migratorPool.query(`UPDATE public.profiles SET status = 'suspended' WHERE id = $1`, [
      userId,
    ]);

    const sessionsLeft = await migratorPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM auth.sessions WHERE user_id = $1`,
      [userId]
    );
    expect(Number(sessionsLeft.rows[0]?.count)).toBe(0);

    // Existing cookie is now rejected by /api/v1/me
    const revokedMeRes = await getMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "GET",
        headers: { cookie: cookieHeader },
      })
    );
    expect(revokedMeRes.status).toBe(401);

    // New login attempt while suspended or deactivated is blocked
    const suspendedLogin = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, password: "Password123!" }),
      })
    );
    expect(suspendedLogin.status).toBe(403);

    await migratorPool.query(`UPDATE public.profiles SET status = 'deactivated' WHERE id = $1`, [
      userId,
    ]);
    const deactivatedLogin = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, password: "Password123!" }),
      })
    );
    expect(deactivatedLogin.status).toBe(403);
  });

  it("enforces /api/v1/me auth, strict profile updates, notification preferences, RLS isolation, and CSRF protection", async () => {
    // 1. Unauthenticated API rejection
    const unauthGet = await getMeHandler(new Request("http://localhost:3000/api/v1/me"));
    expect(unauthGet.status).toBe(401);
    const unauthPatch = await patchMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: "Nobody" }),
      })
    );
    expect(unauthPatch.status).toBe(401);

    const unauthPrefs = await patchPrefsHandler(
      new Request("http://localhost:3000/api/v1/me/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ in_app_enabled: false }),
      })
    );
    expect(unauthPrefs.status).toBe(401);

    // 2. Register two users (A and B)
    const emailA = trackEmail("p2-me-a");
    const emailB = trackEmail("p2-me-b");

    const resA = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "User A", email: emailA, password: "Password123!" }),
      })
    );
    const resB = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "User B", email: emailB, password: "Password123!" }),
      })
    );

    const cookieA = formatCookieHeader(extractCookiePairs(resA));
    const cookieB = formatCookieHeader(extractCookiePairs(resB));

    // 3. GET /api/v1/me returns isolated user A context
    const meARes = await getMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "GET",
        headers: { cookie: cookieA },
      })
    );
    expect(meARes.status).toBe(200);
    const meAJson = await meARes.json();
    expect(meAJson.data.profile.email).toBe(emailA);
    expect(meAJson.data.roles).toEqual(["student"]);
    expect(meAJson.data.managed_domain_ids).toEqual([]);
    expect(meAJson.data.notification_preferences.in_app_enabled).toBe(true);

    // 4. CSRF protection rejects cross-origin PATCH
    const csrfBlocked = await patchMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieA,
          Origin: "https://evil.example",
        },
        body: JSON.stringify({ full_name: "Pwned" }),
      })
    );
    expect(csrfBlocked.status).toBe(403);

    // 5. Privileged field tampering rejected
    const privBlocked = await patchMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieA,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({ status: "suspended", roles: ["super_admin"] }),
      })
    );
    expect(privBlocked.status).toBe(400);

    // 6. Valid profile update succeeds & duplicate username returns 409
    const uname = `user_${randomUUID().slice(0, 8)}`;
    const patchOk = await patchMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieA,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          full_name: "User A Updated",
          username: uname,
          github_handle: "user-a-gh",
        }),
      })
    );
    expect(patchOk.status).toBe(200);
    expect((await patchOk.json()).data.profile.username).toBe(uname);

    const dupUname = await patchMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieB,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({ username: uname }),
      })
    );
    expect(dupUname.status).toBe(409);

    // 7. Notification preference update persists for A without affecting B
    const prefsOk = await patchPrefsHandler(
      new Request("http://localhost:3000/api/v1/me/notification-preferences", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieA,
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({ in_app_enabled: false, announcements: false }),
      })
    );
    expect(prefsOk.status).toBe(200);
    expect((await prefsOk.json()).data.preferences.in_app_enabled).toBe(false);

    const meBRes = await getMeHandler(
      new Request("http://localhost:3000/api/v1/me", {
        method: "GET",
        headers: { cookie: cookieB },
      })
    );
    expect((await meBRes.json()).data.notification_preferences.in_app_enabled).toBe(true);
  });

  it("enforces least-privilege DB isolation for auth_service and 6-role authorization guards", async () => {
    // auth_service must NOT be able to write user_roles or read non-status profile columns
    await expect(authPool.query(`SELECT email FROM public.profiles LIMIT 1`)).rejects.toThrow();
    await expect(
      authPool.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'super_admin')`, [
        randomUUID(),
      ])
    ).rejects.toThrow();
    await expect(authPool.query(`SELECT * FROM public.admin_audit_logs LIMIT 1`)).rejects.toThrow();

    // Verify all 6 roles enforce authorization boundaries
    const allRoles: AppRole[] = [
      "student",
      "evaluator",
      "domain_manager",
      "event_manager",
      "training_admin",
      "super_admin",
    ];
    for (const role of allRoles) {
      const ctx = {
        userId: randomUUID(),
        email: `${role}@test.dev`,
        profile: {
          id: randomUUID(),
          email: `${role}@test.dev`,
          username: null,
          full_name: null,
          avatar_url: null,
          github_handle: null,
          bio: null,
          status: "active" as const,
          onboarding_completed_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        roles: [role],
      };
      expect(() => requireRole(ctx, [role])).not.toThrow();
      if (role !== "super_admin") {
        expect(() => requireRole(ctx, ["super_admin"])).toThrowError(/Insufficient permissions/);
      }
    }
  });

  it("enforces DB-backed rate limiting and CSRF checks on Better Auth endpoints", async () => {
    const rateLimitedAuth = createAuth({
      pool: authPool,
      secret: TEST_AUTH_SECRET,
      baseURL: "http://localhost:3000",
      trustedOrigins: ["http://localhost:3000"],
      github: null,
      rateLimitEnabled: true,
      includeNextCookiesPlugin: false,
      sendResetPassword: async () => {},
    });

    // Cross-origin CSRF rejection on Better Auth POST with cookie
    const csrfRes = await rateLimitedAuth.handler(
      new Request("http://localhost:3000/api/auth/sign-out", {
        method: "POST",
        headers: {
          cookie: "better-auth.session_token=fake-token",
          Origin: "https://evil.example",
        },
      })
    );
    expect(csrfRes.status).toBe(403);

    // Rate limit enforcement on /request-password-reset (max 5 in 900s window)
    const testIp = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
    let saw429 = false;
    for (let i = 0; i < 7; i++) {
      const res = await rateLimitedAuth.handler(
        new Request("http://localhost:3000/api/auth/request-password-reset", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
            "x-forwarded-for": testIp,
          },
          body: JSON.stringify({ email: `rl-${i}@test.dev` }),
        })
      );
      if (res.status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});
