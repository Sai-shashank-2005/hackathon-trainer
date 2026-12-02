import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { requireAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  try {
    await requireAuthenticatedUser();
    redirect("/dashboard");
  } catch {
    // Render registration form for unauthenticated visitors
  }

  const githubEnabled = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);

  return (
    <AuthShell
      title="Create your student account"
      subtitle="Start with Orientation and track your engineering progress."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Already registered?</span>
          <Link
            href="/login"
            className="font-semibold text-[var(--color-action-primary)] hover:underline"
          >
            Sign in
          </Link>
        </div>
      }
    >
      <RegisterForm githubEnabled={githubEnabled} />
    </AuthShell>
  );
}
