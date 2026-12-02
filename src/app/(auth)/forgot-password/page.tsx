import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

export default function AccountHelpPage() {
  return (
    <AuthShell
      title="Need help signing in?"
      subtitle="Contact your training administrator. They can set a new password and securely sign out your existing sessions."
    >
      <Link className="font-semibold underline" href="/login">
        Back to sign in
      </Link>
    </AuthShell>
  );
}
