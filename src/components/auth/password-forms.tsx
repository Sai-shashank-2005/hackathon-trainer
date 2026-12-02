"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Input, Toast } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

export interface PasswordTokenFormProps {
  mode: "reset" | "invite";
  token?: string;
  tokenError?: string;
}

export function PasswordTokenForm({ mode, token, tokenError }: PasswordTokenFormProps) {
  const router = useRouter();
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  if (tokenError || !token) {
    return (
      <div className="flex flex-col gap-4">
        <Toast
          variant="warning"
          title={mode === "invite" ? "Invitation link needed" : "Invalid or expired reset link"}
          description={
            tokenError
              ? "This link is invalid or has expired. Request a new password reset link below."
              : mode === "invite"
                ? "Open the activation link from your invitation email, or request a fresh link."
                : "Request a fresh password reset link to continue."
          }
        />
        <Link href="/forgot-password">
          <Button variant="secondary" className="w-full">
            Request reset link
          </Button>
        </Link>
      </div>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const result = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (result.error) {
        setError(result.error.message || "Unable to update password. The link may have expired.");
        return;
      }

      router.push(mode === "invite" ? "/login?activated=1" : "/login?reset=1");
    } catch {
      setError("Unable to update password right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <Toast variant="error" title="Update failed" description={error} />}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          label="New password"
          type="password"
          name="newPassword"
          autoComplete="new-password"
          hint="Minimum 8 characters."
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />

        <Input
          label="Confirm new password"
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <Button type="submit" loading={loading} className="w-full">
          {mode === "invite" ? "Activate account" : "Save new password"}
        </Button>
      </form>
    </div>
  );
}

export function ForgotPasswordRequestForm() {
  const [email, setEmail] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: "/forgot-password",
      });

      if (result.error && result.error.status === 429) {
        setError("Too many reset requests. Please wait a few minutes before trying again.");
        return;
      }

      setSubmitted(true);
    } catch {
      setError("Unable to process request right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <Toast
        variant="success"
        title="Check your email"
        description="If an account matches that address, a password reset link has been sent."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <Toast variant="error" title="Request blocked" description={error} />}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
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

        <Button type="submit" loading={loading} className="w-full">
          Send reset link
        </Button>
      </form>
    </div>
  );
}
