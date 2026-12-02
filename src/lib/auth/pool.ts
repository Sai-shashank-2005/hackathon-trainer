import { Pool } from "pg";
import { getAuthConfig } from "./env";

const globalForAuthPg = globalThis as unknown as { __devquestAuthPool?: Pool };

/**
 * Creates a pg.Pool scoped to the auth schema for the dedicated auth_service role.
 */
export function createAuthDbPool(connectionString: string, max = 10): Pool {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: auth_service pg.Pool cannot be initialized in browser.");
  }

  return new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    options: "-c search_path=auth,public",
  });
}

/**
 * Returns the shared server-side pg.Pool configured for the dedicated auth_service role.
 * Never uses app_migrator or superuser roles.
 */
export function getAuthDbPool(): Pool {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: auth_service pg.Pool cannot be initialized in browser.");
  }

  if (!globalForAuthPg.__devquestAuthPool) {
    const cfg = getAuthConfig();
    globalForAuthPg.__devquestAuthPool = createAuthDbPool(cfg.authDatabaseUrl, cfg.poolMax);
  }

  return globalForAuthPg.__devquestAuthPool;
}

/**
 * Gracefully drains and closes the shared auth_service pg.Pool.
 */
export async function closeAuthDbPool(): Promise<void> {
  if (globalForAuthPg.__devquestAuthPool) {
    await globalForAuthPg.__devquestAuthPool.end();
    globalForAuthPg.__devquestAuthPool = undefined;
  }
}
