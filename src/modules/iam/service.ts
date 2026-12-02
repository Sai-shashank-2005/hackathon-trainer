import type { Pool, PoolClient } from "pg";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import type { UpdateNotificationPreferencesInput, UpdateProfileInput } from "./schemas";
import type { ActiveUserContext, AppRole, NotificationPreferences, Profile } from "./types";

async function loadActiveUserFromClient(
  client: PoolClient,
  userId: string
): Promise<ActiveUserContext> {
  const profileRes = await client.query<Profile>(
    `SELECT id, email, username, full_name, avatar_url, github_handle, bio, status,
            onboarding_completed_at, created_at, updated_at
     FROM public.profiles
     WHERE id = $1`,
    [userId]
  );

  const profile = profileRes.rows[0];
  if (!profile) {
    throw new AppError("UNAUTHORIZED", "User profile not found.");
  }

  if (profile.status !== "active") {
    throw new AppError(
      "ACCOUNT_INACTIVE",
      `Account is currently ${profile.status}. Contact an administrator.`
    );
  }

  const rolesRes = await client.query<{ role: AppRole }>(
    `SELECT role FROM public.user_roles WHERE user_id = $1`,
    [userId]
  );

  return {
    userId,
    email: profile.email,
    profile,
    roles: rolesRes.rows.map((r) => r.role),
  };
}

/**
 * Resolves and verifies an active user context using transaction-scoped PostgreSQL RLS.
 */
export async function requireActiveUser(
  userId: string | null | undefined,
  pool?: Pool
): Promise<ActiveUserContext> {
  return withUserContext(userId, (client) => loadActiveUserFromClient(client, userId!), pool);
}

/**
 * Verifies the user holds at least one of the required roles.
 */
export function requireRole(ctx: ActiveUserContext, allowedRoles: AppRole[]): void {
  const hasAny = ctx.roles.some((role) => allowedRoles.includes(role));
  if (!hasAny) {
    throw new AppError("FORBIDDEN", "Insufficient permissions for this operation.");
  }
}

/**
 * Returns the /api/v1/me context (profile, roles, managed_domain_ids, notification_preferences).
 */
export async function getMeContext(userId: string | null | undefined, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const ctx = await loadActiveUserFromClient(client, userId!);
      const prefRes = await client.query<NotificationPreferences>(
        `SELECT user_id, in_app_enabled, domain_published, task_published, submission_reviewed,
                achievement_unlocked, competition_updates, announcements, email_digest, updated_at
         FROM public.notification_preferences
         WHERE user_id = $1`,
        [ctx.userId]
      );

      const dmRes = await client.query<{ domain_id: string }>(
        `SELECT domain_id FROM public.domain_managers WHERE user_id = $1`,
        [ctx.userId]
      );

      let stats: Record<string, unknown> | null = null;
      try {
        const statsRes = await client.query(
          `SELECT total_xp, weekly_xp, weekly_reset_at, tasks_completed, first_blood_count,
                  current_streak_days, longest_streak_days, last_active_date
           FROM public.user_stats WHERE user_id = $1`,
          [ctx.userId]
        );
        stats = statsRes.rows[0] ?? null;
      } catch {
        stats = null;
      }

      return {
        profile: ctx.profile,
        roles: ctx.roles,
        managed_domain_ids: dmRes.rows.map((r) => r.domain_id),
        notification_preferences: prefRes.rows[0] ?? null,
        stats,
      };
    },
    pool
  );
}

const ALLOWED_PROFILE_FIELDS = new Set([
  "full_name",
  "username",
  "github_handle",
  "bio",
  "avatar_url",
]);

/**
 * Updates allowed self-profile columns inside transaction-scoped RLS.
 */
export async function updateMyProfile(
  userId: string | null | undefined,
  input: UpdateProfileInput,
  pool?: Pool
): Promise<Profile> {
  const entries = Object.entries(input).filter(
    ([key, val]) => ALLOWED_PROFILE_FIELDS.has(key) && val !== undefined
  );
  if (entries.length === 0) {
    throw new AppError("VALIDATION_ERROR", "At least one field must be provided.");
  }

  return withUserContext(
    userId,
    async (client) => {
      await loadActiveUserFromClient(client, userId!);

      const setClauses = entries.map(([col], idx) => `${col} = $${idx + 2}`);
      const values = [userId!, ...entries.map(([, val]) => val)];

      try {
        const res = await client.query<Profile>(
          `UPDATE public.profiles
           SET ${setClauses.join(", ")}
           WHERE id = $1
           RETURNING id, email, username, full_name, avatar_url, github_handle, bio, status,
                     onboarding_completed_at, created_at, updated_at`,
          values
        );
        const updated = res.rows[0];
        if (!updated) {
          throw new AppError("FORBIDDEN", "Profile update not permitted.");
        }
        return updated;
      } catch (err: unknown) {
        if (typeof err === "object" && err !== null && "code" in err && err.code === "23505") {
          throw new AppError("CONFLICT", "Username is already taken.");
        }
        throw err;
      }
    },
    pool
  );
}

const ALLOWED_PREF_FIELDS = new Set([
  "in_app_enabled",
  "domain_published",
  "task_published",
  "submission_reviewed",
  "achievement_unlocked",
  "competition_updates",
  "announcements",
  "email_digest",
]);

/**
 * Updates caller notification preferences inside transaction-scoped RLS.
 */
export async function updateMyNotificationPreferences(
  userId: string | null | undefined,
  input: UpdateNotificationPreferencesInput,
  pool?: Pool
): Promise<NotificationPreferences> {
  const entries = Object.entries(input).filter(
    ([key, val]) => ALLOWED_PREF_FIELDS.has(key) && val !== undefined
  );
  if (entries.length === 0) {
    throw new AppError("VALIDATION_ERROR", "At least one preference field must be provided.");
  }

  return withUserContext(
    userId,
    async (client) => {
      await loadActiveUserFromClient(client, userId!);

      const setClauses = entries.map(([col], idx) => `${col} = $${idx + 2}`);
      const values = [userId!, ...entries.map(([, val]) => val)];

      const res = await client.query<NotificationPreferences>(
        `UPDATE public.notification_preferences
         SET ${setClauses.join(", ")}
         WHERE user_id = $1
         RETURNING user_id, in_app_enabled, domain_published, task_published, submission_reviewed,
                   achievement_unlocked, competition_updates, announcements, email_digest, updated_at`,
        values
      );
      const updated = res.rows[0];
      if (!updated) {
        throw new AppError("INTERNAL_ERROR", "Failed to update notification preferences.");
      }
      return updated;
    },
    pool
  );
}
