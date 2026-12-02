import type { NextResponse } from "next/server";
import { createRequestId, jsonError } from "./envelope";
import { AppError } from "./errors";
import { logRequest } from "@/lib/logger";

function extractOrigin(headerValue: string | null): string | null {
  if (!headerValue || headerValue === "null") {
    return null;
  }
  try {
    return new URL(headerValue).origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the trusted origins allowed for same-origin mutating requests.
 */
export function getAllowedOrigins(requestUrl: string): Set<string> {
  const origins = new Set<string>();
  const reqOrigin = extractOrigin(requestUrl);
  if (reqOrigin) origins.add(reqOrigin);

  const appOrigin = extractOrigin(process.env.NEXT_PUBLIC_APP_URL ?? null);
  if (appOrigin) origins.add(appOrigin);

  for (const extra of (process.env.AUTH_TRUSTED_ORIGINS ?? "").split(",")) {
    const trimmed = extractOrigin(extra.trim());
    if (trimmed) origins.add(trimmed);
  }

  return origins;
}

/**
 * Enforces CSRF protection for cookie-authenticated state-changing Route Handlers.
 */
export function assertSameOriginForMutation(request: Request): void {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new AppError("FORBIDDEN", "Cross-site mutation request rejected.");
  }

  const hasCookie = request.headers.has("cookie");
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");

  if (!hasCookie && !originHeader && !refererHeader) {
    return;
  }

  const allowed = getAllowedOrigins(request.url);
  const candidateOrigin = extractOrigin(originHeader) ?? extractOrigin(refererHeader);

  if (!candidateOrigin || !allowed.has(candidateOrigin)) {
    throw new AppError("FORBIDDEN", "CSRF origin check failed.");
  }
}

/**
 * Extracts best-effort client IP address for rate-limiting keys.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates that a route parameter or query parameter is a well-formed UUID.
 */
export function assertUuid(value: string, field = "id"): string {
  if (!UUID_REGEX.test(value)) {
    throw new AppError("VALIDATION_ERROR", `Invalid ${field} format.`, [
      { field, issue: "Must be a valid UUID" },
    ]);
  }
  return value;
}

/**
 * Parses JSON request body and converts malformed JSON into a 400 VALIDATION_ERROR.
 */
export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("VALIDATION_ERROR", "Request body must be valid JSON.");
  }
}

/**
 * Executes an API Route Handler with consistent request_id tracing, structured logging, and error mapping.
 */
export async function withApiHandler(
  request: Request,
  handler: (context: { requestId: string }) => Promise<{ response: NextResponse; userId?: string }>
): Promise<NextResponse> {
  const requestId = createRequestId();
  const startedAt = Date.now();
  const url = new URL(request.url);

  try {
    const { response, userId } = await handler({ requestId });
    logRequest({
      request_id: requestId,
      method: request.method,
      path: url.pathname,
      status_code: response.status,
      duration_ms: Date.now() - startedAt,
      user_id: userId,
    });
    return response;
  } catch (err) {
    const errorResponse = jsonError(err, requestId);
    logRequest({
      request_id: requestId,
      method: request.method,
      path: url.pathname,
      status_code: errorResponse.status,
      duration_ms: Date.now() - startedAt,
    });
    return errorResponse;
  }
}
