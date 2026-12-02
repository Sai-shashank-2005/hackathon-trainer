import type { Pool, PoolClient } from "pg";
import { AppError } from "@/lib/api/errors";
import { getDbPool } from "./pool";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Executes a callback inside an explicit PostgreSQL transaction with transaction-scoped
 * `SET LOCAL app.current_user_id` (`set_config(..., true)`).
 *
 * - Never uses session-level settings, preventing identity leakage across pooled connections.
 * - Fails closed if userId is null, empty, or invalid UUID.
 * - Always commits on success, rolls back on error, and releases the client.
 */
export async function withUserContext<T>(
  userId: string | null | undefined,
  fn: (client: PoolClient) => Promise<T>,
  pool?: Pool
): Promise<T> {
  if (!userId || !UUID_REGEX.test(userId)) {
    throw new AppError("UNAUTHORIZED", "Valid authenticated user identity is required.");
  }

  const targetPool = pool ?? getDbPool();
  const client = await targetPool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve original error if rollback fails on broken connection
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Executes a callback inside a transaction without setting app.current_user_id.
 * Used to verify fail-closed RLS behavior when no user context is present.
 */
export async function withEmptyContext<T>(
  fn: (client: PoolClient) => Promise<T>,
  pool: Pool = getDbPool()
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve original error
    }
    throw err;
  } finally {
    client.release();
  }
}
