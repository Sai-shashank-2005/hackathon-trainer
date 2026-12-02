import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Badge, Button } from "@/components/ui";
import { getServerSession } from "@/lib/auth";
import { withUserContext } from "@/lib/db";

export const dynamic = "force-dynamic";

interface AccountStatusPageProps {
  searchParams: Promise<{ status?: string }>;
}

const STATUS_COPY: Record<
  string,
  { badge: string; heading: string; detail: string; variant: "warning" | "danger" | "info" }
> = {
  suspended: {
    badge: "Suspended",
    heading: "Your account is currently suspended",
    detail:
      "Access to DEVQUEST domains, submissions, and APIs is temporarily paused. Active sessions have been revoked. Contact your training administrator for review.",
    variant: "danger",
  },
  deactivated: {
    badge: "Deactivated",
    heading: "Your account has been deactivated",
    detail:
      "This account is no longer active and all sessions have been revoked. Reach out to your training administrator if you believe this is an error.",
    variant: "danger",
  },
  invited: {
    badge: "Pending Activation",
    heading: "Complete your invitation to continue",
    detail:
      "Your account was created via an administrator invitation and needs a password before signing in. Use your invite link or request a new activation link.",
    variant: "warning",
  },
};

export default async function AccountStatusPage({ searchParams }: AccountStatusPageProps) {
  const params = await searchParams;
  let status = params.status;

  if (!status) {
    try {
      const session = await getServerSession();
      if (session) {
        const res = await withUserContext(session.userId, async (client) => {
          return client.query<{ status: string }>(
            `SELECT status FROM public.profiles WHERE id = $1`,
            [session.userId]
          );
        });
        status = res.rows[0]?.status;
      }
    } catch {
      // Fall back to unauthenticated status guidance
    }
  }

  if (status === "active") {
    redirect("/dashboard");
  }

  const UNKNOWN_STATUS = {
    badge: "Access Check",
    heading: "Sign in to verify your account status",
    detail:
      "We could not verify an active session for this view. Please sign in again or contact your training administrator if you cannot access your workspace.",
    variant: "info" as const,
  };
  const info = (status ? STATUS_COPY[status] : undefined) ?? UNKNOWN_STATUS;

  return (
    <AuthShell
      title="Account access restricted"
      subtitle="Active account verification is required to access DEVQUEST workspaces."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Need to switch accounts?</span>
          <Link
            href="/login"
            className="font-semibold text-[var(--color-action-primary)] hover:underline"
          >
            Return to sign in
          </Link>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Badge variant={info.variant}>
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{info.badge}</span>
          </Badge>
        </div>

        <h3 className="text-lg font-semibold text-[var(--color-primary)]">{info.heading}</h3>
        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{info.detail}</p>

        <div className="flex flex-wrap gap-3 pt-2">
          {status === "invited" && (
            <Link href="/forgot-password">
              <Button variant="primary">Request activation link</Button>
            </Link>
          )}
          <Link href="/login">
            <Button variant="secondary">Back to sign in</Button>
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
