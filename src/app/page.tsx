import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, Button, Card, ProgressBar } from "@/components/ui";
import { requireAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Public landing page; redirects authenticated active users to /dashboard.
 */
export default async function HomePage() {
  if (process.env.AUTH_DATABASE_URL && process.env.AUTH_SECRET) {
    try {
      await requireAuthenticatedUser();
      redirect("/dashboard");
    } catch {
      // Render public landing for unauthenticated visitors
    }
  }

  return (
    <main id="main-content" className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-12">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="first-blood">DEVQUEST</Badge>
          <Badge variant="info">Light-First MVP</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[var(--color-primary)]">
          DEVQUEST Engineering &amp; Hackathon Training Platform
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Sign in or register to access engineering learning tracks, evidence submissions, and
          cohort leaderboards.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link href="/login">
            <Button variant="primary">Sign in</Button>
          </Link>
          <Link href="/register">
            <Button variant="secondary">Create account</Button>
          </Link>
        </div>
      </header>

      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-[var(--color-primary)]">
          Core UI Primitives &amp; WCAG 2.2 AA Tokens
        </h2>
        <ProgressBar value={65} max={100} label="Design Token Contrast Check" />
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="success">Approved</Badge>
          <Badge variant="warning">Pending Review</Badge>
          <Badge variant="danger">Rejected</Badge>
        </div>
      </Card>
    </main>
  );
}
