import nodemailer from "nodemailer";
import { runService } from "./runtime";

if (!process.env.SMTP_HOST || !process.env.SMTP_FROM)
  throw new Error("SMTP_HOST and SMTP_FROM are required.");
const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  requireTLS: process.env.NODE_ENV === "production" && process.env.SMTP_SECURE !== "true",
  auth: process.env.SMTP_USER
    ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    : undefined,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
});
void runService("notifications", async (pool) => {
  const jobs = await pool.query<{
    id: string;
    recipient: string;
    subject: string;
    body: string;
    lease_token: string;
  }>("SELECT * FROM public.claim_emails(5)");
  for (const job of jobs.rows) {
    let sent = false;
    try {
      const result = await transport.sendMail({
        from: process.env.SMTP_FROM,
        to: job.recipient,
        subject: job.subject,
        text: `${job.body}\n\nOpen DEVQUEST: ${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}`,
        messageId: `<${job.id}@devquest>`,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      sent = result.accepted.length > 0;
    } catch {
      console.error(JSON.stringify({ event: "email.delivery_failed", job_id: job.id }));
    }
    await pool.query("SELECT public.finish_email($1, $2, $3)", [job.id, job.lease_token, sent]);
  }
}).finally(() => transport.close());
