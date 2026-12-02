import { hashPassword } from "better-auth/crypto";
import type { Pool } from "pg";
import { z } from "zod";
import { withUserContext } from "@/lib/db";
import { AppError } from "@/lib/api/errors";
import { requireRole, type ActiveUserContext } from "@/modules/iam";

export const SetStudentPasswordSchema = z.strictObject({
  password: z.string().min(12).max(128),
  reason: z.string().trim().min(3).max(500),
});

export async function setStudentPassword(
  actor: ActiveUserContext,
  studentId: string,
  input: z.infer<typeof SetStudentPasswordSchema>,
  pool?: Pool
) {
  requireRole(actor, ["training_admin", "super_admin"]);
  const validated = SetStudentPasswordSchema.parse(input);
  const hash = await hashPassword(validated.password);
  try {
    await withUserContext(
      actor.userId,
      async (client) => {
        await client.query("SELECT public.admin_set_student_password($1, $2, $3)", [
          studentId,
          hash,
          validated.reason,
        ]);
      },
      pool
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("FORBIDDEN:"))
      throw new AppError(
        "FORBIDDEN",
        "Only active or invited student accounts can have their password changed here."
      );
    if (error instanceof Error && error.message.startsWith("NOT_FOUND:"))
      throw new AppError("NOT_FOUND", "Student not found.");
    throw error;
  }
  return { changed: true, sessions_revoked: true };
}
