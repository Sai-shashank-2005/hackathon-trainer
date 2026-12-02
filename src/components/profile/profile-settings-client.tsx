"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Toast } from "@/components/ui";
import type { NotificationPreferences, Profile } from "@/modules/iam";

export interface ProfileSettingsClientProps {
  initialProfile: Profile;
  initialPreferences: NotificationPreferences;
}

const PREF_ITEMS: Array<{
  key: keyof Omit<NotificationPreferences, "user_id" | "updated_at">;
  label: string;
  description: string;
}> = [
  {
    key: "email_digest",
    label: "Daily announcement email",
    description:
      "Email me a daily summary of announcements. Off by default; delivered after midnight UTC.",
  },
  {
    key: "in_app_enabled",
    label: "In-app notifications",
    description: "Show real-time alerts in your DEVQUEST notification bell.",
  },
  {
    key: "domain_published",
    label: "New domains published",
    description: "Notify when a new engineering domain opens for training.",
  },
  {
    key: "task_published",
    label: "New tasks published",
    description: "Notify when new tasks are released in active domains.",
  },
  {
    key: "submission_reviewed",
    label: "Submission evaluations",
    description: "Notify when an evaluator approves or requests changes on your work.",
  },
  {
    key: "achievement_unlocked",
    label: "Achievements & First Blood",
    description: "Notify when you unlock badges or earn First Blood bonuses.",
  },
  {
    key: "competition_updates",
    label: "Competition updates",
    description: "Notify about competition starts, standings, and closing reminders.",
  },
  {
    key: "announcements",
    label: "Platform announcements",
    description: "Receive cohort and training administrator announcements.",
  },
];

export function ProfileSettingsClient({
  initialProfile,
  initialPreferences,
}: ProfileSettingsClientProps) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState(initialProfile.full_name ?? "");
  const [username, setUsername] = React.useState(initialProfile.username ?? "");
  const [githubHandle, setGithubHandle] = React.useState(initialProfile.github_handle ?? "");
  const [avatarUrl, setAvatarUrl] = React.useState(initialProfile.avatar_url ?? "");
  const [bio, setBio] = React.useState(initialProfile.bio ?? "");
  const [profileSaving, setProfileSaving] = React.useState(false);
  const [profileNotice, setProfileNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  const [prefs, setPrefs] = React.useState(initialPreferences);
  const [prefsSaving, setPrefsSaving] = React.useState(false);
  const [prefsNotice, setPrefsNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileNotice(null);

    const payload: Record<string, string> = {};
    if (fullName.trim()) payload.full_name = fullName.trim();
    if (username.trim()) payload.username = username.trim();
    if (githubHandle.trim()) payload.github_handle = githubHandle.trim();
    if (avatarUrl.trim()) payload.avatar_url = avatarUrl.trim();
    if (bio.trim()) payload.bio = bio.trim();

    if (Object.keys(payload).length === 0) {
      setProfileNotice({
        variant: "error",
        title: "Nothing to update",
        description: "Enter at least one profile field to save.",
      });
      return;
    }

    setProfileSaving(true);
    try {
      const res = await fetch("/api/v1/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setProfileNotice({
          variant: "error",
          title: "Profile update failed",
          description: json?.error?.message || "Check your inputs and try again.",
        });
        return;
      }

      setProfileNotice({
        variant: "success",
        title: "Profile saved",
        description: "Your profile changes have been persisted.",
      });
      router.refresh();
    } catch {
      setProfileNotice({
        variant: "error",
        title: "Network error",
        description: "Could not reach the profile API.",
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleSavePreferences(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPrefsNotice(null);
    setPrefsSaving(true);

    try {
      const res = await fetch("/api/v1/me/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          in_app_enabled: prefs.in_app_enabled,
          domain_published: prefs.domain_published,
          task_published: prefs.task_published,
          submission_reviewed: prefs.submission_reviewed,
          achievement_unlocked: prefs.achievement_unlocked,
          competition_updates: prefs.competition_updates,
          announcements: prefs.announcements,
          email_digest: prefs.email_digest ?? false,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPrefsNotice({
          variant: "error",
          title: "Could not save preferences",
          description: json?.error?.message || "Please try again.",
        });
        return;
      }

      if (json?.data?.preferences) {
        setPrefs(json.data.preferences);
      }
      setPrefsNotice({
        variant: "success",
        title: "Preferences updated",
        description: "Your notification settings are saved.",
      });
    } catch {
      setPrefsNotice({
        variant: "error",
        title: "Network error",
        description: "Could not save notification preferences.",
      });
    } finally {
      setPrefsSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card className="flex flex-col gap-5">
        <header>
          <h2 className="text-lg font-semibold text-[var(--color-primary)]">Profile details</h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Update your public learner handle, GitHub username, and bio.
          </p>
        </header>

        {profileNotice && (
          <Toast
            variant={profileNotice.variant}
            title={profileNotice.title}
            description={profileNotice.description}
          />
        )}

        <form onSubmit={handleSaveProfile} className="flex flex-col gap-4" noValidate>
          <Input
            label="Full name"
            name="full_name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={100}
          />
          <Input
            label="Username"
            name="username"
            monospace
            hint="3–32 characters: letters, numbers, underscores, or hyphens."
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={32}
          />
          <Input
            label="GitHub handle"
            name="github_handle"
            monospace
            hint="Used to link repository submissions."
            value={githubHandle}
            onChange={(e) => setGithubHandle(e.target.value)}
            maxLength={39}
          />
          <Input
            label="Avatar URL"
            name="avatar_url"
            type="url"
            hint="Must start with https://"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="profile-bio"
              className="text-sm font-medium text-[var(--color-text-primary)]"
            >
              Bio
            </label>
            <textarea
              id="profile-bio"
              name="bio"
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-[6px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3 text-sm text-[var(--color-text-primary)]"
            />
          </div>

          <Button type="submit" loading={profileSaving}>
            Save profile
          </Button>
        </form>
      </Card>

      <Card className="flex flex-col gap-5">
        <header>
          <h2 className="text-lg font-semibold text-[var(--color-primary)]">
            Notification preferences
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Choose which platform updates appear in your feed.
          </p>
        </header>

        {prefsNotice && (
          <Toast
            variant={prefsNotice.variant}
            title={prefsNotice.title}
            description={prefsNotice.description}
          />
        )}

        <form onSubmit={handleSavePreferences} className="flex flex-col gap-4">
          <div className="flex flex-col gap-3">
            {PREF_ITEMS.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start gap-3 rounded-[8px] border border-[var(--color-border-subtle)] p-3 hover:bg-[var(--color-bg-canvas)]"
              >
                <input
                  type="checkbox"
                  checked={Boolean(prefs[item.key])}
                  onChange={(e) =>
                    setPrefs((prev) => ({
                      ...prev,
                      [item.key]: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-[var(--color-action-primary)]"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-[var(--color-text-primary)]">
                    {item.label}
                  </span>
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    {item.description}
                  </span>
                </span>
              </label>
            ))}
          </div>

          <Button type="submit" variant="navy" loading={prefsSaving}>
            Save preferences
          </Button>
        </form>
      </Card>
    </div>
  );
}
