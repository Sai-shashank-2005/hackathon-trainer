import * as React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

/**
 * Standard surface container with consistent 12px radius and subtle border.
 */
export function Card({ interactive = false, className = "", children, ...props }: CardProps) {
  return (
    <div
      className={`rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5 ${
        interactive
          ? "transition-shadow duration-150 hover:shadow-[var(--shadow-level-1)] motion-reduce:transition-none"
          : ""
      } ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
