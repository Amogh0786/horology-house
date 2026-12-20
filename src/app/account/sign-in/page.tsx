import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { SignInForm } from "@/components/store/sign-in-form";
import { getCurrentUser } from "@/services/auth.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to view your watch orders, dispatch timelines, and GST invoices.",
};

export default async function SignInPage({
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
          Client Account
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal text-foreground">Sign In</h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Access your order history, live fulfillment timeline, and downloadable tax invoices.
        </p>

        <div className="mt-6">
          <SignInForm redirectTo={redirectTo} />
        </div>

        <div className="mt-6 space-y-2 border-t border-border pt-5 text-xs text-muted-foreground">
          <p>
            New to Horology House?{" "}
            <Link
              href={`/account/register?next=${encodeURIComponent(redirectTo)}`}
              className="text-foreground underline underline-offset-4"
            >
              Create an account
            </Link>
            .
          </p>
          <p>
            Looking up a single shipment without signing in?{" "}
            <Link href="/track-order" className="text-foreground underline underline-offset-4">
              Track your order
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
