import { headers } from "next/headers";
import type { Pool } from "pg";
import { AppError } from "@/lib/api/errors";
import { requireActiveUser } from "@/modules/iam";
import type { ActiveUserContext } from "@/modules/iam";
import { getAuth, type AuthInstance } from "./server";

export interface ResolvedSession {
  userId: string;
  sessionId: string;
  expiresAt: Date;
}

/**
 * Resolves the Better Auth DB-backed session from explicit request headers.
 * Never trusts client-supplied user IDs or unverified claims.
 */
export async function getSessionFromHeaders(
  requestHeaders: Headers,
  authInstance: AuthInstance = getAuth()
): Promise<ResolvedSession | null> {
  const sessionResult = await authInstance.api.getSession({
    headers: requestHeaders,
  });

  if (!sessionResult?.user?.id || !sessionResult.session?.id) {
    return null;
  }

  return {
    userId: sessionResult.user.id,
    sessionId: sessionResult.session.id,
    expiresAt: new Date(sessionResult.session.expiresAt),
  };
}

/**
 * Resolves the Better Auth session from the current Next.js Server Component / Route Handler context.
 */
export async function getServerSession(): Promise<ResolvedSession | null> {
  const requestHeaders = await headers();
  return getSessionFromHeaders(requestHeaders);
}

/**
 * Verifies both a valid Better Auth DB session and an active PostgreSQL profile under RLS.
 */
export async function requireAuthenticatedUser(
  requestHeaders?: Headers,
  options?: { authInstance?: AuthInstance; dbPool?: Pool }
): Promise<ActiveUserContext> {
  const hdrs = requestHeaders ?? (await headers());
  const session = await getSessionFromHeaders(hdrs, options?.authInstance);

  if (!session) {
    throw new AppError("UNAUTHORIZED", "Authentication required.");
  }

  return requireActiveUser(session.userId, options?.dbPool);
}
