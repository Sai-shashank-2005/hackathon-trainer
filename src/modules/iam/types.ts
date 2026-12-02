export type AppRole =
  "student" | "evaluator" | "domain_manager" | "event_manager" | "training_admin" | "super_admin";

export type AccountStatus = "invited" | "active" | "suspended" | "deactivated";

export interface Profile {
  id: string;
  email: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  github_handle: string | null;
  bio: string | null;
  status: AccountStatus;
  onboarding_completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationPreferences {
  user_id: string;
  in_app_enabled: boolean;
  domain_published: boolean;
  task_published: boolean;
  submission_reviewed: boolean;
  achievement_unlocked: boolean;
  competition_updates: boolean;
  announcements: boolean;
  email_digest?: boolean;
  updated_at: string;
}

export interface ActiveUserContext {
  userId: string;
  email: string;
  profile: Profile;
  roles: AppRole[];
}
