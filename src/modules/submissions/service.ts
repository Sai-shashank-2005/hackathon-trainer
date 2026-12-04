import { evaluateQuiz } from "./quiz-evaluator";
import net from "node:net";
import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import { assertEvidenceKeyOwnership } from "@/lib/storage";
import { checkTaskAccessAndPrerequisites } from "@/modules/tasks";
import { evaluateTerminalLab } from "@/modules/terminal";

const PRIVATE_HOSTNAME_SUFFIXES = [".local", ".internal", ".localhost", ".arpa"];

function isBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split(".").map((n) => Number(n));
    const [a, b] = parts;
    if (a === undefined || b === undefined) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    return (
      lower === "::1" ||
      lower === "::" ||
      lower.startsWith("fe80:") ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("::ffff:127.") ||
      lower.startsWith("::ffff:10.") ||
      lower.startsWith("::ffff:169.254.") ||
      lower.startsWith("::ffff:192.168.")
    );
  }
  return false;
}

/**
 * Validates public HTTPS evidence URLs and rejects SSRF / internal / non-HTTPS targets.
 */
export function assertSafeExternalUrl(rawUrl: string, requireGithubHost = false): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError("VALIDATION_ERROR", "Evidence URL must be a valid URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new AppError("VALIDATION_ERROR", "Evidence URL must use HTTPS.");
  }

  if (parsed.username || parsed.password) {
    throw new AppError("VALIDATION_ERROR", "Credentials in URLs are not permitted.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !hostname ||
    hostname === "localhost" ||
    PRIVATE_HOSTNAME_SUFFIXES.some((s) => hostname.endsWith(s)) ||
    isBlockedIp(hostname)
  ) {
    throw new AppError("VALIDATION_ERROR", "Internal or private URLs are not permitted.");
  }

  if (requireGithubHost && hostname !== "github.com" && hostname !== "www.github.com") {
    throw new AppError("VALIDATION_ERROR", "URL must point to github.com.");
  }

  return parsed.toString();
}

export const CreateSubmissionSchema = z.strictObject({
  github_url: z.string().trim().url().optional(),
  submission_text: z.string().trim().max(10000).optional(),
  attachment_paths: z.array(z.string().trim().min(1)).max(5).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  competition_id: z.string().uuid().optional(),
});

export type CreateSubmissionInput = z.infer<typeof CreateSubmissionSchema>;

/**
 * Lists the authenticated student's submissions and reviews for a task.
 */
export async function listMyTaskSubmissions(userId: string, taskId: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const subsRes = await client.query(
        `SELECT s.id, s.user_id, s.task_id, s.task_version_id, s.competition_id,
                s.submission_format, s.github_url, s.submission_text, s.attachment_paths,
                s.payload, s.status, s.attempt_number, s.submitted_at, s.evaluated_at,
                (
                  SELECT json_agg(
                    json_build_object(
                      'id', sr.id,
                      'decision', sr.decision,
                      'feedback_md', sr.feedback_md,
                      'rubric_scores', sr.rubric_scores,
                      'created_at', sr.created_at
                    )
                    ORDER BY sr.created_at DESC
                  )
                  FROM public.submission_reviews sr
                  WHERE sr.submission_id = s.id
                ) AS reviews
         FROM public.submissions s
         WHERE s.user_id = $1 AND s.task_id = $2
         ORDER BY s.attempt_number DESC, s.submitted_at DESC`,
        [userId, taskId]
      );

      return subsRes.rows;
    },
    pool
  );
}

/**
 * Submits evidence for a task idempotently. Auto-evaluates when task.evaluation_mode = 'auto'.
 */
export async function submitTaskEvidence(
  userId: string,
  taskId: string,
  idempotencyKey: string,
  input: CreateSubmissionInput,
  pool?: Pool
) {
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Idempotency-Key header must be between 8 and 128 characters."
    );
  }

  return withUserContext(
    userId,
    async (client) => {
      // Idempotency replay check first
      const existingRes = await client.query(
        `SELECT * FROM public.submissions WHERE user_id = $1 AND idempotency_key = $2`,
        [userId, idempotencyKey]
      );
      if (existingRes.rows[0]) {
        return {
          submission: existingRes.rows[0],
          replayed: true,
          evaluation: null,
        };
      }

      const access = await checkTaskAccessAndPrerequisites(client, userId, taskId);
      if (!access.unlocked) {
        throw new AppError("FORBIDDEN", access.lockReason || "Task is locked.");
      }

      const taskRes = await client.query<{
        id: string;
        current_version_id: string | null;
        submission_format: string;
        evaluation_mode: string;
        available_from: string | null;
        deadline_at: string | null;
        verification_config: Record<string, unknown>;
      }>(
        `SELECT t.id, t.current_version_id, t.submission_format, t.evaluation_mode,
                t.available_from, t.deadline_at,
                COALESCE(tv.verification_config, '{}'::jsonb) AS verification_config
         FROM public.tasks t
         LEFT JOIN public.task_versions tv ON tv.id = t.current_version_id
         WHERE t.id = $1 AND t.status = 'published'`,
        [taskId]
      );

      const task = taskRes.rows[0];
      if (!task || !task.current_version_id) {
        throw new AppError("NOT_FOUND", "Published task version not found.");
      }

      const now = Date.now();
      if (task.available_from && new Date(task.available_from).getTime() > now) {
        throw new AppError("UNPROCESSABLE_ENTITY", "This task is not yet open for submissions.");
      }
      if (task.deadline_at && new Date(task.deadline_at).getTime() < now) {
        throw new AppError(
          "UNPROCESSABLE_ENTITY",
          "The submission deadline for this task has passed."
        );
      }

      // Check existing pending or approved submission
      const dupRes = await client.query<{ status: string }>(
        `SELECT status FROM public.submissions
         WHERE user_id = $1 AND task_id = $2 AND status IN ('pending', 'under_review', 'approved')
         LIMIT 1`,
        [userId, taskId]
      );
      if (dupRes.rows[0]) {
        throw new AppError(
          "CONFLICT",
          dupRes.rows[0].status === "approved"
            ? "Task has already been approved."
            : "A submission is already pending review for this task."
        );
      }

      // Validate submission evidence per task format
      let sanitizedGithubUrl: string | null = null;
      if (input.github_url) {
        sanitizedGithubUrl = assertSafeExternalUrl(
          input.github_url,
          task.submission_format === "github_url"
        );
      }

      const attachments = input.attachment_paths ?? [];
      for (const pathKey of attachments) {
        assertEvidenceKeyOwnership(userId, pathKey);
      }

      const terminalLabId =
        typeof task.verification_config?.terminal_lab === "string"
          ? task.verification_config.terminal_lab
          : null;
      const rawTerminalCommands = input.payload?.terminal_commands;
      const hasTerminalCommands = Boolean(terminalLabId) && Array.isArray(rawTerminalCommands);

      let terminalFeedback: string | null = null;
      if (
        terminalLabId &&
        (hasTerminalCommands ||
          (!sanitizedGithubUrl && !input.submission_text && attachments.length === 0))
      ) {
        if (
          !Array.isArray(rawTerminalCommands) ||
          rawTerminalCommands.length === 0 ||
          rawTerminalCommands.length > 200 ||
          rawTerminalCommands.some((c) => typeof c !== "string" || c.length > 500)
        ) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Run commands in the interactive terminal to complete the lab objectives before submitting."
          );
        }
        const labEval = evaluateTerminalLab(terminalLabId, rawTerminalCommands);
        if (!labEval) {
          throw new AppError("UNPROCESSABLE_ENTITY", "Terminal lab is not configured.");
        }
        if (!labEval.allPassed) {
          const remaining = labEval.items
            .filter((item) => !item.completed)
            .map((item) => item.label)
            .join("; ");
          throw new AppError(
            "VALIDATION_ERROR",
            `Complete all terminal lab objectives first. Remaining: ${remaining}`
          );
        }
        terminalFeedback = `All ${labEval.totalCount} terminal lab objectives verified automatically.`;
      } else {
        if (task.submission_format === "github_url" && !sanitizedGithubUrl) {
          throw new AppError("VALIDATION_ERROR", "A valid GitHub HTTPS URL is required.");
        }
        if (
          task.submission_format === "text" &&
          (!input.submission_text || input.submission_text.trim().length === 0)
        ) {
          throw new AppError("VALIDATION_ERROR", "Submission text is required.");
        }
        if (task.submission_format === "file_upload" && attachments.length === 0) {
          throw new AppError(
            "VALIDATION_ERROR",
            "At least one uploaded evidence file is required."
          );
        }
        if (
          task.submission_format === "url_and_notes" &&
          !sanitizedGithubUrl &&
          !input.submission_text
        ) {
          throw new AppError("VALIDATION_ERROR", "Provide a repository URL or submission notes.");
        }
      }

      // Check auto-eval requirements if applicable
      if (task.evaluation_mode === "auto") {
        const minLen = Number(task.verification_config?.min_text_length ?? 0);
        if (minLen > 0 && (input.submission_text?.trim().length ?? 0) < minLen) {
          throw new AppError(
            "VALIDATION_ERROR",
            `Submission text must be at least ${minLen} characters.`
          );
        }
        if (task.verification_config?.require_all_steps) {
          const incompleteRes = await client.query<{ count: string }>(
            `SELECT count(*)::text AS count
             FROM public.task_steps ts
             LEFT JOIN public.step_completions sc
               ON sc.task_step_id = ts.id AND sc.user_id = $1
             WHERE ts.task_version_id = $2
               AND ts.is_required = true
               AND sc.task_step_id IS NULL`,
            [userId, task.current_version_id]
          );
          if (Number(incompleteRes.rows[0]?.count ?? 0) > 0) {
            throw new AppError(
              "UNPROCESSABLE_ENTITY",
              "Complete all required subtasks before submitting."
            );
          }
        }
      }

      const attemptRes = await client.query<{ next_attempt: number }>(
        `SELECT COALESCE(MAX(attempt_number), 0) + 1 AS next_attempt
         FROM public.submissions WHERE user_id = $1 AND task_id = $2`,
        [userId, taskId]
      );
      const attemptNumber = attemptRes.rows[0]?.next_attempt ?? 1;

      let insertedId: string;
      try {
        const insertRes = await client.query<{ id: string }>(
          `INSERT INTO public.submissions (
             user_id, task_id, task_version_id, competition_id, submission_format,
             github_url, submission_text, attachment_paths, payload, status,
             attempt_number, idempotency_key
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', $10, $11)
           RETURNING id`,
          [
            userId,
            taskId,
            task.current_version_id,
            input.competition_id ?? null,
            task.submission_format,
            sanitizedGithubUrl,
            input.submission_text ?? null,
            attachments,
            JSON.stringify(input.payload ?? {}),
            attemptNumber,
            idempotencyKey,
          ]
        );
        insertedId = insertRes.rows[0]!.id;
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Duplicate or conflicting submission.");
        }
        throw err;
      }

      await client.query(
        `INSERT INTO public.user_task_progress (user_id, task_id, status, started_at, last_activity_at)
         VALUES ($1, $2, 'submitted', now(), now())
         ON CONFLICT (user_id, task_id)
         DO UPDATE SET status = 'submitted', last_activity_at = now()`,
        [userId, taskId]
      );

      const quizResult =
        task.submission_format === "quiz_answers"
          ? evaluateQuiz(task.verification_config.quiz_id, input.payload?.answers)
          : null;
      let evaluation: Record<string, unknown> | null = null;
      if (task.evaluation_mode === "auto") {
        const evalRes = await client.query<{ evaluate_submission: Record<string, unknown> }>(
          `SELECT public.evaluate_submission($1, NULL, $2::text, $3, '{}'::jsonb) AS evaluate_submission`,
          [
            insertedId,
            quizResult && !quizResult.passed ? "rejected" : "approved",
            quizResult?.feedback ?? terminalFeedback ?? "Auto-verified upon submission.",
          ]
        );
        evaluation = evalRes.rows[0]?.evaluate_submission ?? null;
      }

      const finalSubRes = await client.query(`SELECT * FROM public.submissions WHERE id = $1`, [
        insertedId,
      ]);

      return {
        submission: finalSubRes.rows[0],
        replayed: false,
        evaluation,
      };
    },
    pool
  );
}
