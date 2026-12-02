// For databases upgraded before the operator created worker_service.
import { Pool } from "pg";
const pool = new Pool({ connectionString: process.env.MIGRATOR_DATABASE_URL, max: 1 });
try {
  await pool.query("GRANT USAGE ON SCHEMA public TO worker_service");
  await pool.query(
    "GRANT EXECUTE ON FUNCTION public.worker_heartbeat(text,text), public.worker_maintenance(), public.claim_emails(integer), public.finish_email(uuid,uuid,boolean) TO worker_service"
  );
  console.info("Worker capabilities granted.");
} finally {
  await pool.end();
}
