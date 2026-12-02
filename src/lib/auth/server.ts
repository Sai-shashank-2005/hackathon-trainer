import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import type { Pool } from "pg";
import { getAuthConfig } from "./env";
import { getAuthDbPool } from "./pool";

export type ResetPasswordSender = (data: {
  user: { id: string; email: string; name: string };
  url: string;
  token: string;
}) => Promise<void>;

export interface CreateAuthOptions {
  pool?: Pool;
  secret?: string;
  baseURL?: string;
  trustedOrigins?: string[];
  github?: { clientId: string; clientSecret: string } | null;
  sendResetPassword?: ResetPasswordSender;
  rateLimitEnabled?: boolean;
  includeNextCookiesPlugin?: boolean;
}

const defaultResetPasswordSender: ResetPasswordSender = async ({ user }) => {
  // Structured non-sensitive audit log; never log raw reset tokens or secrets.
  console.info(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "info",
      event: "auth.password_reset_dispatched",
      user_id: user.id,
    })
  );
};

async function assertProfileCanCreateSession(pool: Pool, userId: string): Promise<void> {
  const res = await pool.query<{ status: string }>(
    `SELECT status FROM public.profiles WHERE id = $1`,
    [userId]
  );

  const status = res.rows[0]?.status;
  if (!status) {
    return;
  }

  if (status === "suspended" || status === "deactivated") {
    await pool.query(`DELETE FROM auth.sessions WHERE user_id = $1`, [userId]);
    throw APIError.from("FORBIDDEN", {
      message: `Account is currently ${status}. Contact an administrator.`,
      code: "ACCOUNT_INACTIVE",
    });
  }

  if (status === "invited") {
    throw APIError.from("FORBIDDEN", {
      message: "Account invitation must be activated before signing in.",
      code: "ACCOUNT_INVITED",
    });
  }
}

/**
 * Builds a Better Auth server instance backed by self-hosted PostgreSQL (`auth_service` role).
 */
export function createAuth(options: CreateAuthOptions = {}) {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: Better Auth server cannot be initialized in browser.");
  }

  const hasExplicitOverrides = Boolean(options.pool && options.secret && options.baseURL);
  const envConfig = hasExplicitOverrides ? null : getAuthConfig();

  const pool = options.pool ?? getAuthDbPool();
  const secret = options.secret ?? envConfig!.authSecret;
  const baseURL = options.baseURL ?? envConfig!.appUrl;
  const trustedOrigins = options.trustedOrigins ?? envConfig?.trustedOrigins ?? [baseURL];

  const githubCreds =
    options.github !== undefined
      ? options.github
      : envConfig?.githubClientId && envConfig?.githubClientSecret
        ? { clientId: envConfig.githubClientId, clientSecret: envConfig.githubClientSecret }
        : null;

  const isHttpsProd = process.env.NODE_ENV === "production" && baseURL.startsWith("https://");

  const sendReset = options.sendResetPassword ?? defaultResetPasswordSender;

  return betterAuth({
    appName: "DEVQUEST",
    disabledPaths: options.sendResetPassword
      ? []
      : ["/request-password-reset", "/reset-password", "/reset-password/:token"],
    baseURL,
    secret,
    database: pool,
    user: {
      modelName: "users",
      fields: {
        emailVerified: "email_verified",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },
    session: {
      modelName: "sessions",
      fields: {
        expiresAt: "expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
        userId: "user_id",
      },
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // renew daily on active usage
    },
    account: {
      modelName: "accounts",
      fields: {
        accountId: "account_id",
        providerId: "provider_id",
        userId: "user_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },
    verification: {
      modelName: "verifications",
      fields: {
        expiresAt: "expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 3600,
      sendResetPassword: async (data) => {
        await sendReset({
          user: {
            id: data.user.id,
            email: data.user.email,
            name: data.user.name,
          },
          url: data.url,
          token: data.token,
        });
      },
      onPasswordReset: async ({ user }) => {
        await pool.query(`SELECT public.activate_invited_user($1)`, [user.id]);
      },
    },
    socialProviders: githubCreds
      ? {
          github: {
            clientId: githubCreds.clientId,
            clientSecret: githubCreds.clientSecret,
            mapProfileToUser: (profile) => ({
              name: profile.name || profile.login,
              email: profile.email,
              image: profile.avatar_url,
            }),
          },
        }
      : undefined,
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await pool.query(`SELECT public.provision_new_user($1, $2, $3, $4)`, [
              user.id,
              user.email,
              user.name ?? null,
              user.image ?? null,
            ]);
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            await assertProfileCanCreateSession(pool, session.userId);
          },
        },
      },
    },
    trustedOrigins,
    rateLimit: {
      enabled: options.rateLimitEnabled ?? true,
      storage: "database",
      modelName: "rate_limits",
      fields: {
        lastRequest: "last_request",
      },
      window: 900,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 900, max: 10 },
        "/sign-up/email": { window: 900, max: 10 },
        "/request-password-reset": { window: 900, max: 5 },
        "/reset-password": { window: 900, max: 5 },
      },
    },
    advanced: {
      database: {
        generateId: "uuid",
      },
      cookiePrefix: "better-auth",
      // Keep cookie name exactly `better-auth.session_token` across all environments (matches openapi.yaml)
      useSecureCookies: false,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isHttpsProd,
      },
      cookies: {
        session_token: {
          name: "better-auth.session_token",
          attributes: {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            secure: isHttpsProd,
          },
        },
      },
      disableCSRFCheck: false,
      disableOriginCheck: false,
    },
    plugins: options.includeNextCookiesPlugin === false ? [] : [nextCookies()],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { __devquestAuth?: AuthInstance };

/**
 * Returns the lazily initialized Better Auth server singleton.
 * Lazy initialization ensures `next build` succeeds without runtime DB/secret env vars.
 */
export function getAuth(): AuthInstance {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: Better Auth server cannot be accessed in browser.");
  }

  if (!globalForAuth.__devquestAuth) {
    globalForAuth.__devquestAuth = createAuth();
  }

  return globalForAuth.__devquestAuth;
}

/**
 * Resets the cached Better Auth singleton (for isolated test suites).
 */
export function resetAuthSingleton(): void {
  globalForAuth.__devquestAuth = undefined;
}
