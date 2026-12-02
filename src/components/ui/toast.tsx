import * as React from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

export type ToastVariant = "success" | "info" | "warning" | "error";

export interface ToastProps {
  variant?: ToastVariant;
  title: string;
  description?: string;
}

const TOAST_STYLES: Record<ToastVariant, { bg: string; icon: React.ReactNode }> = {
  success: {
    bg: "border-[var(--color-success-fg)]/30 bg-[var(--color-success-bg)] text-[var(--color-success-fg)]",
    icon: <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  info: {
    bg: "border-[var(--color-info-fg)]/30 bg-[var(--color-info-bg)] text-[var(--color-info-fg)]",
    icon: <Info className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  warning: {
    bg: "border-[var(--color-warning-fg)]/30 bg-[var(--color-warning-bg)] text-[var(--color-warning-fg)]",
    icon: <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  error: {
    bg: "border-[var(--color-danger-fg)]/30 bg-[var(--color-danger-bg)] text-[var(--color-danger-fg)]",
    icon: <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
};

/**
 * Accessible status toast using polite live region.
 */
export function Toast({ variant = "info", title, description }: ToastProps) {
  const style = TOAST_STYLES[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={`flex items-start gap-2.5 rounded-[8px] border px-4 py-3 text-sm shadow-[var(--shadow-level-2)] ${style.bg}`}
    >
      <span className="mt-0.5">{style.icon}</span>
      <div>
        <p className="font-medium">{title}</p>
        {description && <p className="mt-0.5 text-xs opacity-90">{description}</p>}
      </div>
    </div>
  );
}
