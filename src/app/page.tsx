import { Badge, Button, Card, ProgressBar } from "@/components/ui";

/**
 * Milestone M0 foundation & design-system verification page.
 * Business routes and Supabase integration begin in M1+.
 */
export default function HomePage() {
  return (
    <main id="main-content" className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-12">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="first-blood">M0 Foundation</Badge>
          <Badge variant="info">Light-First MVP</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[var(--color-primary)]">
          DEVQUEST Design System &amp; Engineering Foundation
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Milestone M0 scaffold verified. Authentication, database tables, and learning domains will
          be implemented in Milestones M1–M5.
        </p>
      </header>

      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-[var(--color-primary)]">
          Core UI Primitives &amp; WCAG 2.2 AA Tokens
        </h2>
        <ProgressBar value={65} max={100} label="Design Token Contrast Check" />
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Primary Action</Button>
          <Button variant="navy">Navy Action</Button>
          <Button variant="secondary">Secondary</Button>
          <Badge variant="success">Approved</Badge>
          <Badge variant="warning">Pending Review</Badge>
          <Badge variant="danger">Rejected</Badge>
        </div>
      </Card>
    </main>
  );
}
