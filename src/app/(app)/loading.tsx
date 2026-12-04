export default function LoadingWorkspace() {
  return (
    <div role="status" aria-label="Loading workspace" className="space-y-6">
      <p className="text-sm text-[var(--color-text-secondary)]">Loading your workspace…</p>
      <div className="h-20 rounded-xl bg-[var(--color-bg-subtle)] motion-safe:animate-pulse" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-32 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] motion-safe:animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}
