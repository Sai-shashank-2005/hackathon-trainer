import { AppError } from "./errors";
import { createHash } from "node:crypto";
import { getDbPool } from "@/lib/db";

export async function checkSharedRateLimit(options: RateLimitOptions): Promise<void> {
  const key = createHash("sha256").update(options.key).digest("hex");
  const result = await getDbPool().query<{ allowed: boolean }>(
    "SELECT public.consume_rate_limit($1, $2, $3) AS allowed",
    [key, options.maxRequests, Math.ceil(options.windowMs / 1000)]
  );
  if (!result.rows[0]?.allowed)
    throw new AppError("RATE_LIMITED", "Too many requests. Please try again shortly.");
}

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

export interface RateLimitOptions {
  key: string;
  maxRequests: number;
  windowMs: number;
  nowMs?: number;
}

/**
 * In-memory sliding-window rate limiter for single-instance MVP Route Handlers.
 */
export function checkRateLimit({
  key,
  maxRequests,
  windowMs,
  nowMs = Date.now(),
}: RateLimitOptions): { remaining: number } {
  const cutoff = nowMs - windowMs;
  const existing = buckets.get(key) ?? { timestamps: [] };
  const recent = existing.timestamps.filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    buckets.set(key, { timestamps: recent });
    throw new AppError("RATE_LIMITED", "Too many requests. Please try again shortly.");
  }

  recent.push(nowMs);
  buckets.set(key, { timestamps: recent });
  return { remaining: maxRequests - recent.length };
}

/**
 * Clears in-memory rate-limit buckets (for isolated unit tests).
 */
export function resetRateLimitBuckets(): void {
  buckets.clear();
}
