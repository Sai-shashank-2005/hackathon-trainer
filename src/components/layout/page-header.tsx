import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-5 border-b border-[var(--color-border-subtle)] pb-6">
      <div className="max-w-2xl space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)] sm:text-3xl">
          {title}
        </h1>
        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{description}</p>
      </div>
      {action}
    </header>
  );
}
