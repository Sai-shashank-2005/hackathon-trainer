import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "better-auth.session_token";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/onboarding",
  "/domains",
  "/tasks",
  "/leaderboard",
  "/competitions",
  "/notifications",
  "/profile",
  "/admin",
];

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Edge pre-check for protected UI routes plus baseline HTTP security headers.
 * Authoritative session validation and active-profile enforcement happen in Node.js via
 * `requireAuthenticatedUser()` and PostgreSQL RLS.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isProtectedRoute(pathname)) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!sessionCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
  }

  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
