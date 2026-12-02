import * as React from "react";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

/**
 * Consistent empty-state panel with constructive next action.
 */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-6 py-10 text-center">
      {icon && <div className="mb-3 text-[var(--color-primary)]">{icon}</div>}
      <h3 className="text-base font-semibold text-[var(--color-primary)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--color-text-secondary)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
