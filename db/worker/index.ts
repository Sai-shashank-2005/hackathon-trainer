import cron from "node-cron";
import { runService } from "./runtime";
import { Pool } from "pg";

/**
 * Runs a single weekly XP reset cycle via PostgreSQL SECURITY DEFINER function.
 */
export async function runWeeklyXpReset(pool: Pool): Promise<number> {
  const res = await pool.query<{ updated: number }>(
    `SELECT public.worker_reset_weekly_xp() AS updated`
  );
  const updated = res.rows[0]?.updated ?? 0;
  console.info(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "info",
      event: "worker.weekly_xp_reset",
      users_reset: updated,
    })
  );
  return updated;
}

/**
 * Transitions scheduled/active competitions and emits deduplicated 24h ending-soon alerts.
 */
export async function runCompetitionSyncAndAlerts(pool: Pool): Promise<{
  activated: number;
  ended: number;
  alerts_sent: number;
}> {
  const res = await pool.query<{
    result: { activated: number; ended: number; alerts_sent: number };
  }>(`SELECT public.worker_sync_competitions_and_alerts() AS result`);
  const summary = res.rows[0]?.result ?? { activated: 0, ended: 0, alerts_sent: 0 };
  console.info(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "info",
      event: "worker.competition_sync",
      ...summary,
    })
  );
  return summary;
}

/**
 * Starts scheduled cron jobs for DEVQUEST background maintenance.
 */
export function startWorkerScheduler(connectionString: string) {
  const pool = new Pool({ connectionString, max: 3 });

  const weeklyResetTask = cron.schedule(
    "0 0 * * 1",
    () => {
      void runWeeklyXpReset(pool).catch((err) => {
        console.error("Weekly XP reset failed:", err);
      });
    },
    { timezone: "Asia/Kolkata" }
  );

  const competitionSyncTask = cron.schedule(
    "*/15 * * * *",
    () => {
      void runCompetitionSyncAndAlerts(pool).catch((err) => {
        console.error("Competition sync failed:", err);
      });
    },
    { timezone: "UTC" }
  );

  return {
    pool,
    stop: async () => {
      weeklyResetTask.stop();
      competitionSyncTask.stop();
      await pool.end();
    },
  };
}

if (require.main === module) {
  void runService("maintenance", async (pool) => {
    await pool.query("SELECT public.worker_maintenance()");
  });
}
