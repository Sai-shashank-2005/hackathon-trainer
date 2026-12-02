import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { Pool } from "pg";

// Sequential work prevents overlapping ticks. Database leases coordinate replicas.
export async function runService(service: string, tick: (pool: Pool) => Promise<void>) {
  const connectionString = process.env.WORKER_DATABASE_URL;
  if (!connectionString)
    throw new Error("WORKER_DATABASE_URL is required (restricted worker_service role).");
  const pool = new Pool({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 5000,
    statement_timeout: 30000,
  });
  const instance = randomUUID();
  let stopping = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.on(signal, () => {
      stopping = true;
    });
  try {
    while (!stopping) {
      try {
        await tick(pool);
        await pool.query("SELECT public.worker_heartbeat($1, $2)", [service, instance]);
        await writeFile(`/tmp/devquest-${service}-heartbeat`, String(Date.now()));
      } catch {
        // Database/SMTP errors can contain connection credentials or recipient data.
        console.error(JSON.stringify({ event: "worker.tick_failed", service }));
      }
      for (let i = 0; i < 15 && !stopping; i++)
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  } finally {
    await pool.end();
  }
}
