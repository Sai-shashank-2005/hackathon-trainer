// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assertSameOriginForMutation, parseJsonBody } from "@/lib/api/request-security";
import { getAuthConfig } from "@/lib/auth/env";
import { sanitizeNextPath } from "@/lib/auth/redirect";

describe("P2 Server Auth Security Helpers", () => {
  describe("sanitizeNextPath", () => {
    it("allows safe relative internal paths", () => {
      expect(sanitizeNextPath("/dashboard")).toBe("/dashboard");
      expect(sanitizeNextPath("/profile?tab=notifications")).toBe("/profile?tab=notifications");
    });

    it("blocks open-redirect payloads", () => {
      expect(sanitizeNextPath("https://evil.example/phish")).toBe("/dashboard");
      expect(sanitizeNextPath("//evil.example")).toBe("/dashboard");
      expect(sanitizeNextPath("/\\evil.example")).toBe("/dashboard");
      expect(sanitizeNextPath(undefined)).toBe("/dashboard");
    });
  });

  describe("CSRF & JSON boundary guards", () => {
    it("accepts same-origin cookie-authenticated mutations", () => {
      const req = new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          cookie: "better-auth.session_token=abc",
          origin: "http://localhost:3000",
          "sec-fetch-site": "same-origin",
        },
      });
      expect(() => assertSameOriginForMutation(req)).not.toThrow();
    });

    it("rejects cross-origin and missing-origin cookie mutations", () => {
      const crossOriginReq = new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          cookie: "better-auth.session_token=abc",
          origin: "https://evil.example",
        },
      });
      expect(() => assertSameOriginForMutation(crossOriginReq)).toThrowError(
        /CSRF origin check failed/
      );

      const crossSiteHeaderReq = new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          cookie: "better-auth.session_token=abc",
          origin: "http://localhost:3000",
          "sec-fetch-site": "cross-site",
        },
      });
      expect(() => assertSameOriginForMutation(crossSiteHeaderReq)).toThrowError(
        /Cross-site mutation request rejected/
      );

      const missingOriginReq = new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        headers: {
          cookie: "better-auth.session_token=abc",
        },
      });
      expect(() => assertSameOriginForMutation(missingOriginReq)).toThrowError(
        /CSRF origin check failed/
      );
    });

    it("rejects invalid JSON bodies with VALIDATION_ERROR", async () => {
      const badReq = new Request("http://localhost:3000/api/v1/me", {
        method: "PATCH",
        body: "{not-json",
      });
      await expect(parseJsonBody(badReq)).rejects.toMatchObject({
        code: "VALIDATION_ERROR",
      });
    });
  });

  describe("getAuthConfig", () => {
    it("rejects missing or short AUTH_SECRET", () => {
      const prevUrl = process.env.AUTH_DATABASE_URL;
      const prevSecret = process.env.AUTH_SECRET;
      try {
        process.env.AUTH_DATABASE_URL = "postgresql://auth_service:pw@127.0.0.1:5433/devquest_test";
        process.env.AUTH_SECRET = "too-short";
        expect(() => getAuthConfig()).toThrowError(/AUTH_SECRET/);
      } finally {
        if (prevUrl === undefined) delete process.env.AUTH_DATABASE_URL;
        else process.env.AUTH_DATABASE_URL = prevUrl;
        if (prevSecret === undefined) delete process.env.AUTH_SECRET;
        else process.env.AUTH_SECRET = prevSecret;
      }
    });
  });
});
