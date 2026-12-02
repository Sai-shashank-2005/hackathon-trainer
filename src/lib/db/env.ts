import { z } from "zod";

const DbEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_DATABASE_URL: z.string().min(1).optional(),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
});

export interface DbConfig {
  databaseUrl: string;
  authDatabaseUrl?: string;
  poolMax: number;
}

/**
 * Loads server-only PostgreSQL configuration. Never callable in browser bundles.
 */
export function getDbConfig(): DbConfig {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: Database configuration cannot be accessed in browser.");
  }

  const parsed = DbEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_DATABASE_URL: process.env.AUTH_DATABASE_URL,
    DB_POOL_MAX: process.env.DB_POOL_MAX,
  });

  if (!parsed.success) {
    throw new Error(
      `Invalid database configuration: ${parsed.error.issues.map((i) => i.message).join("; ")}`
    );
  }

  return {
    databaseUrl: parsed.data.DATABASE_URL,
    authDatabaseUrl: parsed.data.AUTH_DATABASE_URL,
    poolMax: parsed.data.DB_POOL_MAX,
  };
}
