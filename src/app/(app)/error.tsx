"use client";
import { Button, Card } from "@/components/ui";
export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-semibold">We couldn’t load this workspace</h1>
      <p className="text-sm">Try again. If this continues, contact your training administrator.</p>
      <Button onClick={reset}>Try again</Button>
    </Card>
  );
}
