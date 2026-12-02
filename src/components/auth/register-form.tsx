"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Github } from "lucide-react";
import { Button, Input, Toast } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

export interface RegisterFormProps {
  githubEnabled?: boolean;
}

export function RegisterForm({ githubEnabled = true }: RegisterFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [githubLoading, setGithubLoading] = React.useState(false);

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError("Full name is required.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const result = await authClient.signUp.email({
        name: trimmedName,
        email: trimmedEmail,
        password,
        callbackURL: "/dashboard",
      });

      if (result.error) {
        setError(result.error.message || "Could not create account.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to create account right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGithubSignUp() {
    setError(null);
    setGithubLoading(true);
    try {
      const result = await authClient.signIn.social({
        provider: "github",
        callbackURL: "/dashboard",
      });
      if (result?.error) {
        setError(result.error.message || "GitHub sign-up failed.");
        setGithubLoading(false);
      }
    } catch {
      setError("Unable to start GitHub sign-up.");
      setGithubLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {error && <Toast variant="error" title="Registration failed" description={error} />}

      <form onSubmit={handleRegister} className="flex flex-col gap-4" noValidate>
        <Input
          label="Full name"
          type="text"
          name="name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />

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

        <Input
          label="Password"
          type="password"
          name="password"
          autoComplete="new-password"
          hint="Minimum 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <Input
          label="Confirm password"
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <Button type="submit" loading={loading} className="w-full">
          Create account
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
            onClick={handleGithubSignUp}
            className="w-full"
          >
            <Github className="h-4 w-4" aria-hidden="true" />
            <span>Sign up with GitHub</span>
          </Button>
        </>
      )}
    </div>
  );
}
