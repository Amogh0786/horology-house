import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminMfaPanel } from "@/components/admin/mfa-panel";
import { SignOutButton } from "@/components/store/sign-out-button";
import { env } from "@/lib/env";
import { getSession } from "@/lib/session";
import { findUserAuthStateById } from "@/repositories/user.repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin MFA Verification",
  description: "Complete TOTP multi-factor verification to access the Horology House admin portal.",
};

export default async function AdminMfaPage() {
  const session = await getSession();
  if (!session) {
    redirect("/account/sign-in?next=/admin/mfa");
  }

  const dbUser = await findUserAuthStateById(session.userId);
  if (!dbUser || !dbUser.isActive || dbUser.role !== "ADMIN") {
    redirect("/");
  }

  if (!env.ADMIN_REQUIRE_MFA || (dbUser.mfaEnabled && session.mfaVerified)) {
    redirect("/admin");
  }

  return (
    <main className="mx-auto max-w-md px-4 py-14 sm:px-6 sm:py-20">
      <AdminMfaPanel mfaEnabled={dbUser.mfaEnabled} adminEmail={dbUser.email} />
      <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
        <Link href="/" className="underline underline-offset-4 hover:text-foreground">
          Return to Storefront
        </Link>
        <SignOutButton />
      </div>
    </main>
  );
}
