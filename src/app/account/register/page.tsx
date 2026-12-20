import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/store/register-form";
import { getCurrentUser } from "@/services/auth.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Register a client account at Horology House for checkout and order tracking.",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect("/account/orders");
  }

  const params = await searchParams;
  const redirectTo =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/account/orders";

  return (
    <main className="mx-auto max-w-md px-4 py-16 sm:px-6 sm:py-24">
      <div className="rounded-sm border border-border bg-card p-6 sm:p-8">
        <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Client Registration
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal text-foreground">Create Account</h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Save delivery addresses, place orders online or via Cash on Delivery, and access GST
          invoices.
        </p>

        <div className="mt-6">
          <RegisterForm redirectTo={redirectTo} />
        </div>

        <div className="mt-6 border-t border-border pt-5 text-xs text-muted-foreground">
          Already registered?{" "}
          <Link
            href={`/account/sign-in?next=${encodeURIComponent(redirectTo)}`}
            className="text-foreground underline underline-offset-4"
          >
            Sign in
          </Link>
          .
        </div>
      </div>
    </main>
  );
}
