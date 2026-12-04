import * as React from "react";

export type BadgeVariant = "neutral" | "success" | "warning" | "danger" | "info" | "first-blood";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-[var(--color-bg-subtle)] text-[var(--color-primary)]",
  success: "bg-[var(--color-success-bg)] text-[var(--color-success-fg)]",
  warning: "bg-[var(--color-warning-bg)] text-[var(--color-warning-fg)]",
  danger: "bg-[var(--color-danger-bg)] text-[var(--color-danger-fg)]",
  info: "bg-[var(--color-info-bg)] text-[var(--color-info-fg)]",
  "first-blood": "bg-[#064e3b] text-[#6ee7b7] border border-[#10b981]/30 font-semibold",
};

/**
 * Concise status pill; pair with icon/text so state is never conveyed by color alone.
 */
export function Badge({ variant = "neutral", className = "", children, ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE_CLASSES[variant]} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
}
