import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

export default function AccountHelpPage() {
  return (
    <AuthShell
      title="Your invitation is ready"
      subtitle="Ask your training administrator for your initial password, then sign in to start your training."
    >
      <Link className="font-semibold underline" href="/login">
        Back to sign in
      </Link>
    </AuthShell>
  );
}
