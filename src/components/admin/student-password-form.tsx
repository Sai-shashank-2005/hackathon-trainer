"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Toast } from "@/components/ui";

export function StudentPasswordForm({
  student,
  onClose,
}: {
  student: { id: string; email: string };
  onClose: () => void;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("Passwords must match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/admin/students/${student.id}/password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, reason }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error?.message || "Could not change the password.");
        return;
      }
      setPassword("");
      setConfirmation("");
      setReason("");
      setSaved(true);
      router.refresh();
    } catch {
      setError("Connection failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="border-[var(--color-primary)]">
      <h2 className="text-lg font-semibold">Set student password</h2>
      <p className="mt-1 break-all text-sm text-[var(--color-text-secondary)]">{student.email}</p>
      <p className="my-3 text-sm">
        Existing sessions will be signed out. Invited accounts will become active. Share the new
        password with the student through your approved private channel.
      </p>
      {saved ? (
        <div className="space-y-3">
          <Toast
            variant="success"
            title="Password updated"
            description="The student can now sign in with the new password."
          />
          <Button onClick={onClose}>Done</Button>
        </div>
      ) : (
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          {error && (
            <div role="alert" className="sm:col-span-2">
              <Toast variant="error" title="Password not changed" description={error} />
            </div>
          )}
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
          <div className="sm:col-span-2">
            <Input
              label="Reason for change (recorded in audit log)"
              minLength={3}
              maxLength={500}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" loading={busy}>
              Save password and sign out sessions
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
