import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { AppError } from "@/lib/api/errors";
import { requireAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let user;
  try {
    user = await requireAuthenticatedUser();
  } catch (err) {
    if (err instanceof AppError && err.code === "ACCOUNT_INACTIVE") {
      redirect("/account-status");
    }
    redirect("/login");
  }

  return (
    <AppShell profile={user.profile} roles={user.roles}>
      {children}
    </AppShell>
  );
}
