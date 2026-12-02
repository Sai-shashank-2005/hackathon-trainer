// @vitest-environment node
import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";
import {
  UpdateNotificationPreferencesSchema,
  UpdateProfileSchema,
  requireRole,
} from "@/modules/iam";
import type { ActiveUserContext } from "@/modules/iam";

describe("IAM unit tests", () => {
  describe("UpdateProfileSchema", () => {
    it("accepts valid self-service profile fields", () => {
      const parsed = UpdateProfileSchema.safeParse({
        full_name: "Ada Lovelace",
        username: "ada_lovelace-1",
        github_handle: "adalovelace",
        bio: "Computing pioneer",
        avatar_url: "https://example.com/ada.png",
      });
      expect(parsed.success).toBe(true);
    });

    it("rejects non-HTTPS avatar URLs", () => {
      const parsed = UpdateProfileSchema.safeParse({
        avatar_url: "http://example.com/ada.png",
      });
      expect(parsed.success).toBe(false);
    });

    it("rejects invalid usernames and github handles", () => {
      expect(UpdateProfileSchema.safeParse({ username: "ab" }).success).toBe(false);
      expect(UpdateProfileSchema.safeParse({ username: "bad user!" }).success).toBe(false);
      expect(UpdateProfileSchema.safeParse({ github_handle: "bad_handle" }).success).toBe(false);
    });

    it("rejects privileged or unknown fields (strictObject)", () => {
      expect(UpdateProfileSchema.safeParse({ status: "active" }).success).toBe(false);
      expect(UpdateProfileSchema.safeParse({ email: "evil@example.com" }).success).toBe(false);
      expect(
        UpdateProfileSchema.safeParse({ onboarding_completed_at: "2026-01-01T00:00:00Z" }).success
      ).toBe(false);
      expect(UpdateProfileSchema.safeParse({ roles: ["super_admin"] }).success).toBe(false);
    });
  });

  describe("UpdateNotificationPreferencesSchema", () => {
    it("accepts valid boolean notification flags", () => {
      const parsed = UpdateNotificationPreferencesSchema.safeParse({
        in_app_enabled: false,
        submission_reviewed: true,
      });
      expect(parsed.success).toBe(true);
    });

    it("rejects unknown fields", () => {
      expect(
        UpdateNotificationPreferencesSchema.safeParse({
          user_id: "00000000-0000-0000-0000-000000000001",
        }).success
      ).toBe(false);
    });
  });

  describe("withUserContext fail-closed identity validation", () => {
    it("rejects null, undefined, empty, and malformed UUIDs before touching DB", async () => {
      for (const badId of [
        null,
        undefined,
        "",
        "not-a-uuid",
        "12345",
        "'; DROP TABLE profiles;--",
      ]) {
        await expect(withUserContext(badId, async () => "ok")).rejects.toMatchObject({
          code: "UNAUTHORIZED",
        });
      }
    });
  });

  describe("requireRole", () => {
    const baseCtx: ActiveUserContext = {
      userId: "00000000-0000-0000-0000-000000000001",
      email: "student@example.com",
      profile: {
        id: "00000000-0000-0000-0000-000000000001",
        email: "student@example.com",
        username: "student1",
        full_name: "Student One",
        avatar_url: null,
        github_handle: null,
        bio: null,
        status: "active",
        onboarding_completed_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      roles: ["student", "evaluator"],
    };

    it("allows when user holds at least one required role", () => {
      expect(() => requireRole(baseCtx, ["evaluator", "training_admin"])).not.toThrow();
    });

    it("throws FORBIDDEN when user lacks all required roles", () => {
      expect(() => requireRole(baseCtx, ["training_admin", "super_admin"])).toThrowError(AppError);
      try {
        requireRole(baseCtx, ["super_admin"]);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe("FORBIDDEN");
      }
    });
  });
});
