import { z } from "zod";

/**
 * Strict profile self-update schema.
 * Privileged fields (status, email, onboarding_completed_at) are rejected both here and by DB column grants.
 */
export const UpdateProfileSchema = z.strictObject({
  full_name: z.string().trim().min(1).max(100).optional(),
  username: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9_-]{3,32}$/,
      "Username must be 3-32 alphanumeric, underscore, or hyphen chars."
    )
    .optional(),
  github_handle: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9-]{1,39}$/, "Invalid GitHub handle format.")
    .optional(),
  bio: z.string().trim().max(500).optional(),
  avatar_url: z
    .string()
    .trim()
    .url()
    .refine((val) => val.startsWith("https://"), "Avatar URL must use HTTPS.")
    .optional(),
});

export const UpdateNotificationPreferencesSchema = z.strictObject({
  in_app_enabled: z.boolean().optional(),
  domain_published: z.boolean().optional(),
  task_published: z.boolean().optional(),
  submission_reviewed: z.boolean().optional(),
  achievement_unlocked: z.boolean().optional(),
  competition_updates: z.boolean().optional(),
  announcements: z.boolean().optional(),
  email_digest: z.boolean().optional(),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof UpdateNotificationPreferencesSchema
>;
