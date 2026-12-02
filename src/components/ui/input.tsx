import * as React from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  monospace?: boolean;
}

/**
 * Accessible text input with explicit label, hint, and error binding.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ id, label, hint, error, monospace = false, className = "", ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium text-[var(--color-text-primary)]">
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`h-10 w-full rounded-[6px] border bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)]/70 ${
            error ? "border-[var(--color-danger-fg)]" : "border-[var(--color-border-subtle)]"
          } ${monospace ? "font-mono" : ""} ${className}`.trim()}
          {...props}
        />
        {hint && !error && (
          <p id={hintId} className="text-xs text-[var(--color-text-secondary)]">
            {hint}
          </p>
        )}
        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-medium text-[var(--color-danger-fg)]"
          >
            {error}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
