import * as React from "react";

export type ButtonVariant = "primary" | "navy" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--color-action-primary)] text-white hover:bg-[var(--color-action-hover)] border border-transparent",
  navy: "bg-[var(--color-bg-subtle)] text-[var(--color-primary)] hover:bg-[#232e42] border border-[var(--color-border-subtle)]",
  secondary:
    "bg-[var(--color-bg-surface)] text-[var(--color-primary)] border border-[var(--color-border-subtle)] hover:bg-[var(--color-bg-subtle)]",
  ghost:
    "bg-transparent text-[var(--color-primary)] hover:bg-[var(--color-bg-subtle)] border border-transparent",
  danger: "bg-[#b91c1c] text-white hover:bg-[#991b1b] border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm rounded-[6px]",
  md: "h-10 px-4 text-sm rounded-[8px]",
  lg: "h-11 px-5 text-base rounded-[8px]",
};

export function buttonClassName({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return `inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150 motion-reduce:transition-none disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim();
}

/**
 * Accessible button primitive adhering to DEVQUEST WCAG 2.2 AA tokens.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      className = "",
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    return (
      <button
        ref={ref}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={buttonClassName({ variant, size, className })}
        {...props}
      >
        {loading && (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
          />
        )}
        <span>{children}</span>
      </button>
    );
  }
);
Button.displayName = "Button";
