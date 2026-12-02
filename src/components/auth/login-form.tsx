"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Github } from "lucide-react";
import { Button, Input, Toast } from "@/components/ui";
import { authClient } from "@/lib/auth/client";
import { sanitizeNextPath } from "@/lib/auth/redirect";

export interface LoginFormProps {
  nextPath?: string;
  notice?: "activated" | "reset" | "signed_out";
  githubEnabled?: boolean;
}

export function LoginForm({ nextPath, notice, githubEnabled = true }: LoginFormProps) {
  const router = useRouter();
  const safeNext = sanitizeNextPath(nextPath);

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [githubLoading, setGithubLoading] = React.useState(false);

  async function handleEmailSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        callbackURL: safeNext,
      });

      if (result.error) {
        const code = (result.error as { code?: string }).code;
        if (code === "ACCOUNT_INACTIVE") {
          const msg = result.error.message ?? "";
          const inferredStatus = msg.includes("deactivated") ? "deactivated" : "suspended";
          router.push(`/account-status?status=${inferredStatus}`);
          return;
        }
        if (code === "ACCOUNT_INVITED") {
          router.push("/account-status?status=invited");
          return;
        }
        setError(result.error.message || "Invalid email or password.");
        return;
      }

      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGithubSignIn() {
    setError(null);
    setGithubLoading(true);
    try {
      const result = await authClient.signIn.social({
        provider: "github",
        callbackURL: safeNext,
      });
      if (result?.error) {
        setError(result.error.message || "GitHub sign-in failed.");
        setGithubLoading(false);
      }
    } catch {
      setError("Unable to start GitHub sign-in.");
      setGithubLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {notice === "activated" && (
        <Toast
          variant="success"
          title="Account activated"
          description="Your password is set. Sign in to open your workspace."
        />
      )}
      {notice === "reset" && (
        <Toast
          variant="success"
          title="Password updated"
          description="Sign in with your new password."
        />
      )}
      {notice === "signed_out" && (
        <Toast variant="info" title="Signed out" description="Your session has been closed." />
      )}
      {error && <Toast variant="error" title="Sign-in failed" description={error} />}

      <form onSubmit={handleEmailSignIn} className="flex flex-col gap-4" noValidate>
        <Input
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="student@devquest.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <div className="flex flex-col gap-1">
          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[var(--color-action-primary)] hover:underline"
            >
              Contact admin for password
            </Link>
          </div>
        </div>

        <Button type="submit" loading={loading} className="w-full">
          Sign in
        </Button>
      </form>

      {githubEnabled && (
        <>
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[var(--color-border-subtle)]" />
            <span className="mx-3 shrink text-xs text-[var(--color-text-secondary)]">or</span>
            <div className="flex-grow border-t border-[var(--color-border-subtle)]" />
          </div>

          <Button
            type="button"
            variant="secondary"
            loading={githubLoading}
            onClick={handleGithubSignIn}
            className="w-full"
          >
            <Github className="h-4 w-4" aria-hidden="true" />
            <span>Continue with GitHub</span>
          </Button>
        </>
      )}
    </div>
  );
}
