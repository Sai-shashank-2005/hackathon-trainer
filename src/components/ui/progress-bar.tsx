import * as React from "react";

export interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  showPercentage?: boolean;
}

/**
 * Accessible progress bar using DEVQUEST accent fill.
 */
export function ProgressBar({ value, max = 100, label, showPercentage = true }: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const percent = Math.round((clamped / safeMax) * 100);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs font-medium text-[var(--color-text-secondary)]">
        <span>{label}</span>
        {showPercentage && <span className="font-mono tabular-nums">{percent}%</span>}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]"
      >
        <div
          className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
