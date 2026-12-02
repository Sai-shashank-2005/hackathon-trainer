import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { requireAuthenticatedUser } from "@/lib/auth";
import { sanitizeNextPath } from "@/lib/auth/redirect";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; activated?: string; reset?: string; signed_out?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);

  try {
    await requireAuthenticatedUser();
    redirect(nextPath);
  } catch {
    // Unauthenticated or inactive users stay on login
  }

  const notice = params.activated
    ? "activated"
    : params.reset
      ? "reset"
      : params.signed_out
        ? "signed_out"
        : undefined;

  const githubEnabled = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);

  return (
    <AuthShell
      title="Sign in to DEVQUEST"
      subtitle="Access your training domains, submissions, and cohort progress."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>New to DEVQUEST?</span>
          <Link
            href="/register"
            className="font-semibold text-[var(--color-action-primary)] hover:underline"
          >
            Create an account
          </Link>
        </div>
      }
    >
      <LoginForm nextPath={nextPath} notice={notice} githubEnabled={githubEnabled} />
    </AuthShell>
  );
}
