"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Toast } from "@/components/ui";

export function JoinCompetitionButton({
  competitionId,
  initialJoined,
  canJoin,
}: {
  competitionId: string;
  initialJoined: boolean;
  canJoin: boolean;
}) {
  const router = useRouter();
  const [joined, setJoined] = React.useState(initialJoined);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleJoin() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/competitions/${competitionId}/join`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || "Unable to join competition.");
        return;
      }
      setJoined(true);
      router.refresh();
    } catch {
      setError("Network error while joining.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {error && <Toast variant="error" title="Enrollment failed" description={error} />}
      <Button
        type="button"
        variant={joined ? "secondary" : "primary"}
        disabled={joined || !canJoin}
        loading={loading}
        onClick={handleJoin}
      >
        {joined ? "Enrolled" : canJoin ? "Join competition" : "Enrollment closed"}
      </Button>
    </div>
  );
}
