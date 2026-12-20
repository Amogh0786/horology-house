import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth-guards";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  let adminUser;
  try {
    adminUser = await requireAdmin();
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code === "UNAUTHORIZED") {
        redirect("/account/sign-in?next=/admin");
      }
      if (error.code === "MFA_ENROLLMENT_REQUIRED" || error.code === "MFA_REQUIRED") {
        redirect("/admin/mfa");
      }
    }
    redirect("/");
  }

  return (
    <AdminShell adminName={adminUser.name} adminEmail={adminUser.email}>
      {children}
    </AdminShell>
  );
}
