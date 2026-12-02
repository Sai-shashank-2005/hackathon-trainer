import { describe, it, expect, beforeEach } from "vitest";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { createRequestId, jsonError, jsonSuccess } from "@/lib/api/envelope";
import { checkRateLimit, resetRateLimitBuckets } from "@/lib/api/rate-limit";

describe("API Foundation Helpers", () => {
  beforeEach(() => {
    resetRateLimitBuckets();
  });

  it("formats success envelope with request_id", async () => {
    const reqId = createRequestId();
    expect(reqId.startsWith("req_")).toBe(true);
    const res = jsonSuccess({ ok: true }, { request_id: reqId }, 201);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual({ data: { ok: true }, meta: { request_id: reqId } });
  });

  it("maps AppError and ZodError deterministically", async () => {
    const appRes = jsonError(new AppError("FORBIDDEN", "Access denied"), "req_1");
    expect(appRes.status).toBe(403);
    expect(await appRes.json()).toEqual({
      error: { code: "FORBIDDEN", message: "Access denied", request_id: "req_1" },
    });

    const parsed = z.object({ email: z.string().email() }).safeParse({ email: "bad" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const zodRes = jsonError(parsed.error, "req_2");
      expect(zodRes.status).toBe(400);
      const zodBody = await zodRes.json();
      expect(zodBody.error.code).toBe("VALIDATION_ERROR");
      expect(zodBody.error.details[0].field).toBe("email");
    }
  });

  it("enforces sliding-window rate limits", () => {
    checkRateLimit({ key: "u1:submit", maxRequests: 2, windowMs: 60_000, nowMs: 1000 });
    checkRateLimit({ key: "u1:submit", maxRequests: 2, windowMs: 60_000, nowMs: 2000 });
    expect(() =>
      checkRateLimit({ key: "u1:submit", maxRequests: 2, windowMs: 60_000, nowMs: 3000 })
    ).toThrowError(AppError);
  });
});
