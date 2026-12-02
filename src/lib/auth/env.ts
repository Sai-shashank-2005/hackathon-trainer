import { z } from "zod";

const AuthEnvSchema = z.object({
  AUTH_DATABASE_URL: z.string().min(1, "AUTH_DATABASE_URL is required"),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET must be at least 32 characters for secure session signing"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  AUTH_TRUSTED_ORIGINS: z.string().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
});

export interface AuthConfig {
  authDatabaseUrl: string;
  authSecret: string;
  appUrl: string;
  trustedOrigins: string[];
  githubClientId?: string;
  githubClientSecret?: string;
  poolMax: number;
}

/**
 * Loads server-only Better Auth configuration. Never callable in browser bundles.
 */
export function getAuthConfig(): AuthConfig {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: Auth configuration cannot be accessed in browser.");
  }

  const parsed = AuthEnvSchema.safeParse({
    AUTH_DATABASE_URL: process.env.AUTH_DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    AUTH_TRUSTED_ORIGINS: process.env.AUTH_TRUSTED_ORIGINS,
    GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID || undefined,
    GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET || undefined,
    DB_POOL_MAX: process.env.DB_POOL_MAX,
  });

  if (!parsed.success) {
    throw new Error(
      `Invalid auth configuration: ${parsed.error.issues.map((i) => i.message).join("; ")}`
    );
  }

  const extraOrigins = (parsed.data.AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const devLoopbackOrigins: string[] = [];
  if (process.env.NODE_ENV !== "production") {
    try {
      const appUrlParsed = new URL(parsed.data.NEXT_PUBLIC_APP_URL);
      if (appUrlParsed.hostname === "localhost") {
        const loopback = new URL(parsed.data.NEXT_PUBLIC_APP_URL);
        loopback.hostname = "127.0.0.1";
        devLoopbackOrigins.push(loopback.origin);
      } else if (appUrlParsed.hostname === "127.0.0.1") {
        const loopback = new URL(parsed.data.NEXT_PUBLIC_APP_URL);
        loopback.hostname = "localhost";
        devLoopbackOrigins.push(loopback.origin);
      }
    } catch {
      // Ignore malformed URL fallback
    }
  }

  return {
    authDatabaseUrl: parsed.data.AUTH_DATABASE_URL,
    authSecret: parsed.data.AUTH_SECRET,
    appUrl: parsed.data.NEXT_PUBLIC_APP_URL,
    trustedOrigins: Array.from(
      new Set([parsed.data.NEXT_PUBLIC_APP_URL, ...devLoopbackOrigins, ...extraOrigins])
    ),
    githubClientId: parsed.data.GITHUB_CLIENT_ID,
    githubClientSecret: parsed.data.GITHUB_CLIENT_SECRET,
    poolMax: parsed.data.DB_POOL_MAX,
  };
}
