import { Pool } from "pg";
import { getDbConfig } from "./env";

const globalForPg = globalThis as unknown as { __devquestPool?: Pool };

/**
 * Returns the shared server-side pg.Pool configured for the unprivileged app_user role.
 */
export function getDbPool(): Pool {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: pg.Pool cannot be initialized in browser.");
  }

  if (!globalForPg.__devquestPool) {
    const cfg = getDbConfig();
    globalForPg.__devquestPool = new Pool({
      connectionString: cfg.databaseUrl,
      max: cfg.poolMax,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  return globalForPg.__devquestPool;
}

/**
 * Gracefully drains and closes the shared pg.Pool.
 */
export async function closeDbPool(): Promise<void> {
  if (globalForPg.__devquestPool) {
    await globalForPg.__devquestPool.end();
    globalForPg.__devquestPool = undefined;
  }
}

/**
 * Verifies PostgreSQL connectivity using the runtime app_user pool.
 */
export async function checkDbHealth(pool: Pool = getDbPool()): Promise<boolean> {
  const res = await pool.query<{ ok: number }>("SELECT 1 AS ok");
  return res.rows[0]?.ok === 1;
}
