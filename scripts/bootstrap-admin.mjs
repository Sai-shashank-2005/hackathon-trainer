import { Pool } from "pg";

const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
if (!email || !process.env.MIGRATOR_DATABASE_URL) {
  throw new Error("BOOTSTRAP_ADMIN_EMAIL and MIGRATOR_DATABASE_URL are required.");
}
const pool = new Pool({ connectionString: process.env.MIGRATOR_DATABASE_URL, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  const result = await client.query(
    "SELECT id FROM public.profiles WHERE lower(email) = lower($1) AND status = 'active' FOR UPDATE",
    [email]
  );
  if (result.rows.length !== 1)
    throw new Error("Register an active account with this email first.");
  const id = result.rows[0].id;
  await client.query("SELECT set_config('app.current_user_id', $1, true)", [id]);
  const granted = await client.query(
    "INSERT INTO public.user_roles (user_id, role, granted_by) VALUES ($1, 'super_admin', $1) ON CONFLICT DO NOTHING RETURNING user_id",
    [id]
  );
  if (granted.rowCount) {
    await client.query(
      "SELECT public.record_audit_log('super_admin', 'admin.bootstrapped', 'profile', $1, NULL, '{}'::jsonb, 'Operator bootstrap command')",
      [id]
    );
  }
  await client.query("COMMIT");
  console.info("Administrator access verified.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
