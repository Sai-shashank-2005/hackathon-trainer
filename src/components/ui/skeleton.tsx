import * as React from "react";

export interface SkeletonProps {
  className?: string;
}

/**
 * Layout-preserving loading skeleton respecting reduced-motion preferences.
 */
export function Skeleton({ className = "h-4 w-full" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[6px] bg-[var(--color-bg-subtle)] motion-reduce:animate-none ${className}`}
    />
  );
}
