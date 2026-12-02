import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { requireRole, type ActiveUserContext } from "@/modules/iam";

export const ReviewSubmissionSchema = z.strictObject({
  decision: z.enum(["approved", "rejected", "changes_requested"]),
  feedback_md: z.string().trim().min(1).max(5000),
  rubric_scores: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Lists the submission review queue respecting evaluator & scoped domain_manager boundaries.
 */
export async function listAdminReviewQueue(
  ctx: ActiveUserContext,
  options?: {
    status?: string;
    domainId?: string;
    taskId?: string;
    cohortId?: string;
    page?: number;
    limit?: number;
  },
  pool?: Pool
) {
  requireRole(ctx, ["evaluator", "domain_manager", "training_admin", "super_admin"]);
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
  const offset = (page - 1) * limit;

  const isGlobalReviewer =
    ctx.roles.includes("evaluator") ||
    ctx.roles.includes("training_admin") ||
    ctx.roles.includes("super_admin");

  return withUserContext(
    ctx.userId,
    async (client) => {
      const params: unknown[] = [];
      const filters: string[] = [];

      if (options?.status) {
        params.push(options.status);
        filters.push(`s.status = $${params.length}::public.submission_status`);
      }
      if (options?.domainId) {
        params.push(options.domainId);
        filters.push(`l.domain_id = $${params.length}`);
      }
      if (options?.taskId) {
        params.push(options.taskId);
        filters.push(`s.task_id = $${params.length}`);
      }
      if (options?.cohortId) {
        params.push(options.cohortId);
        filters.push(
          `EXISTS (SELECT 1 FROM public.cohort_members cm WHERE cm.user_id = s.user_id AND cm.cohort_id = $${params.length})`
        );
      }
      if (!isGlobalReviewer) {
        params.push(ctx.userId);
        filters.push(
          `EXISTS (SELECT 1 FROM public.domain_managers dm WHERE dm.domain_id = l.domain_id AND dm.user_id = $${params.length})`
        );
      }

      const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
      const countRes = await client.query<{ total: string }>(
        `SELECT count(*)::text AS total
         FROM public.submissions s
         JOIN public.tasks t ON t.id = s.task_id
         JOIN public.levels l ON l.id = t.level_id
         ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      params.push(limit, offset);
      const rowsRes = await client.query(
        `SELECT s.id, s.user_id, s.task_id, s.status, s.attempt_number, s.github_url,
                s.submission_text, s.attachment_paths, s.submitted_at, s.evaluated_at,
                t.title AS task_title, t.xp_reward, d.id AS domain_id, d.title AS domain_title,
                pp.full_name AS student_name, pp.username AS student_username
         FROM public.submissions s
         JOIN public.tasks t ON t.id = s.task_id
         JOIN public.levels l ON l.id = t.level_id
         JOIN public.domains d ON d.id = l.domain_id
         LEFT JOIN public.public_profiles pp ON pp.id = s.user_id
         ${whereClause}
         ORDER BY s.submitted_at ASC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      return {
        items: rowsRes.rows,
        pagination: { page, limit, total, has_more: offset + rowsRes.rows.length < total },
      };
    },
    pool
  );
}

/**
 * Atomically reviews a submission, allocates XP + First Blood, notifies the student, and writes an audit log.
 */
export async function reviewStudentSubmission(
  ctx: ActiveUserContext,
  submissionId: string,
  input: z.infer<typeof ReviewSubmissionSchema>,
  pool?: Pool
) {
  requireRole(ctx, ["evaluator", "domain_manager", "training_admin", "super_admin"]);

  return withUserContext(
    ctx.userId,
    async (client) => {
      const subRes = await client.query<{
        id: string;
        user_id: string;
        task_id: string;
        task_title: string;
        domain_id: string;
      }>(
        `SELECT s.id, s.user_id, s.task_id, t.title AS task_title, l.domain_id
         FROM public.submissions s
         JOIN public.tasks t ON t.id = s.task_id
         JOIN public.levels l ON l.id = t.level_id
         WHERE s.id = $1`,
        [submissionId]
      );
      const sub = subRes.rows[0];
      if (!sub) {
        throw new AppError("NOT_FOUND", "Submission not found.");
      }

      const isGlobalReviewer =
        ctx.roles.includes("evaluator") ||
        ctx.roles.includes("training_admin") ||
        ctx.roles.includes("super_admin");
      if (!isGlobalReviewer) {
        const dmCheck = await client.query<{ ok: boolean }>(`SELECT app.manages_domain($1) AS ok`, [
          sub.domain_id,
        ]);
        if (!dmCheck.rows[0]?.ok) {
          throw new AppError(
            "FORBIDDEN",
            "You can only review submissions in your assigned domains."
          );
        }
      }

      let evalResult: {
        review_id: string;
        submission_id: string;
        status: string;
        xp_awarded: number;
        first_blood_awarded: number;
      };
      try {
        const res = await client.query<{ evaluate_submission: typeof evalResult }>(
          `SELECT public.evaluate_submission($1, $2, $3, $4, $5::jsonb) AS evaluate_submission`,
          [
            submissionId,
            ctx.userId,
            input.decision,
            input.feedback_md,
            JSON.stringify(input.rubric_scores ?? {}),
          ]
        );
        evalResult = res.rows[0]!.evaluate_submission;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("ALREADY_REVIEWED")) {
          throw new AppError("CONFLICT", "Submission has already been reviewed.");
        }
        if (msg.includes("FORBIDDEN")) {
          throw new AppError("FORBIDDEN", msg);
        }
        if (msg.includes("NOT_FOUND")) {
          throw new AppError("NOT_FOUND", msg);
        }
        throw err;
      }

      const actorRole = ctx.roles.includes("super_admin")
        ? "super_admin"
        : ctx.roles.includes("training_admin")
          ? "training_admin"
          : ctx.roles.includes("evaluator")
            ? "evaluator"
            : "domain_manager";

      await client.query(
        `SELECT public.record_audit_log($1::public.app_role, 'submission.reviewed', 'submission', $2, NULL, $3::jsonb, NULL)`,
        [
          actorRole,
          submissionId,
          JSON.stringify({ decision: input.decision, xp_awarded: evalResult.xp_awarded }),
        ]
      );

      // Emit student notification (safe no-op if notification function not yet installed)
      try {
        await client.query(
          `SELECT public.emit_student_notification($1, $2, $3, $4, $5, 'submission', $6)`,
          [
            sub.user_id,
            input.decision === "approved" ? "submission_approved" : "submission_rejected",
            input.decision === "approved"
              ? `Submission approved: ${sub.task_title}`
              : `Feedback received: ${sub.task_title}`,
            input.feedback_md.slice(0, 200),
            `/tasks/${sub.task_id}`,
            submissionId,
          ]
        );
      } catch {
        // Notification helper added in M5 migration
      }

      const updatedSub = await client.query(`SELECT * FROM public.submissions WHERE id = $1`, [
        submissionId,
      ]);
      const reviewRow = await client.query(
        `SELECT * FROM public.submission_reviews WHERE id = $1`,
        [evalResult.review_id]
      );

      return {
        review: reviewRow.rows[0],
        submission: updatedSub.rows[0],
        xp_awarded: evalResult.xp_awarded,
        first_blood_awarded: evalResult.first_blood_awarded,
      };
    },
    pool
  );
}
