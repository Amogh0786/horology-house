import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { CheckoutClient } from "@/components/store/checkout-client";
import { buttonVariants } from "@/components/ui/button";
import { getAddressesForUser } from "@/services/address.service";
import { getCurrentUser } from "@/services/auth.service";
import { getCart } from "@/services/cart.service";
import { getCodPolicy } from "@/services/checkout.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Secure Checkout",
  description: "Complete your Horology House timepiece order via Razorpay or verified COD.",
};

export default async function CheckoutPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/account/sign-in?next=/checkout");
  }

  const [cart, savedAddresses] = await Promise.all([getCart(), getAddressesForUser(user.id)]);
  const codPolicy = getCodPolicy();

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            <Lock className="h-3 w-3 text-accent-text" aria-hidden="true" />
            Encrypted Checkout
          </p>
          <h1 className="mt-2 font-serif text-3xl font-normal text-foreground sm:text-4xl">
            Complete Your Order
          </h1>
        </div>
        <p className="text-xs text-muted-foreground">Signed in as {user.email}</p>
      </div>

      <SectionErrorBoundary sectionTitle="Checkout">
        {!codPolicy.checkoutEnabled ? (
          <div className="rounded-sm border border-border bg-card px-6 py-16 text-center">
            <h2 className="font-serif text-2xl font-normal text-foreground">
              Checkout temporarily paused
            </h2>
            <p className="mt-2 text-xs text-muted-foreground">
              Online checkout is undergoing brief maintenance. Your bag has been preserved.
            </p>
            <Link
              href="/watches"
              className={buttonVariants({ variant: "outline", size: "sm", className: "mt-6" })}
            >
              Return to Catalog
            </Link>
          </div>
        ) : cart.items.length === 0 ? (
          <div className="rounded-sm border border-border bg-card px-6 py-16 text-center">
            <h2 className="font-serif text-2xl font-normal text-foreground">Your bag is empty</h2>
            <p className="mt-2 text-xs text-muted-foreground">
              Select a timepiece from the catalog before proceeding to checkout.
            </p>
            <Link
              href="/watches"
              className={buttonVariants({ variant: "outline", size: "sm", className: "mt-6" })}
            >
              Browse Timepieces
            </Link>
          </div>
        ) : (
          <CheckoutClient
            initialCart={cart}
            savedAddresses={savedAddresses}
            user={{ name: user.name, email: user.email }}
            codPolicy={codPolicy}
          />
        )}
      </SectionErrorBoundary>
    </main>
  );
}
