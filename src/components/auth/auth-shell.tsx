import * as React from "react";
import Link from "next/link";
import { ShieldCheck, Terminal, Trophy } from "lucide-react";

export interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Shared light-first authentication shell aligned with DEVQUEST WCAG 2.2 AA tokens.
 */
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <main
      id="main-content"
      className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-12 lg:items-center lg:px-8"
    >
      <section
        aria-label="DEVQUEST platform overview"
        className="flex flex-col justify-between gap-8 rounded-[16px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-8 text-[var(--color-text-primary)] lg:col-span-5 lg:min-h-[540px]"
      >
        <div className="flex flex-col gap-6">
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--color-primary)]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--color-action-primary)] text-sm font-bold text-white">
              DQ
            </span>
            <span>DEVQUEST</span>
          </Link>

          <div className="flex flex-col gap-3">
            <h1 className="text-2xl font-bold leading-snug tracking-tight text-[var(--color-primary)] lg:text-3xl">
              Practical engineering training built for real team shipping.
            </h1>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Complete domain challenges, submit verified GitHub evidence, earn XP and First Blood
              rewards, and track cohort progress in one place.
            </p>
          </div>
        </div>

        <ul className="flex flex-col gap-4 border-t border-[var(--color-border-subtle)] pt-6 text-sm text-[var(--color-text-primary)]">
          <li className="flex items-start gap-3">
            <Terminal
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <span>Eight engineering domains from Git collaboration to deployment and AI.</span>
          </li>
          <li className="flex items-start gap-3">
            <Trophy
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <span>Reviewed evidence submissions, XP ledgers, and live cohort competitions.</span>
          </li>
          <li className="flex items-start gap-3">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <span>Session-backed authentication with role-based access enforcement.</span>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-6 lg:col-span-7 lg:px-6">
        <div className="mx-auto w-full max-w-md rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6 shadow-[var(--shadow-level-1)] sm:p-8">
          <header className="mb-6 flex flex-col gap-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-primary)]">
              {title}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">{subtitle}</p>
          </header>

          {children}

          {footer && (
            <footer className="mt-6 border-t border-[var(--color-border-subtle)] pt-4 text-sm text-[var(--color-text-secondary)]">
              {footer}
            </footer>
          )}
        </div>
      </section>
    </main>
  );
}
