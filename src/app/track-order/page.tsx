import type { Metadata } from "next";
import Link from "next/link";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { TrackOrderForm } from "@/components/store/track-order-form";
import { getCurrentUser } from "@/services/auth.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Track Order",
  description: "Check live dispatch status and courier tracking details for your watch order.",
};

export default async function TrackOrderPage() {
  const user = await getCurrentUser();

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mb-8 border-b border-border pb-6">
        <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Client Services
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal text-foreground sm:text-4xl">
          Track Your Order
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your order number and the email address used at checkout to inspect shipment status.
          {user ? (
            <>
              {" "}
              You can also view all orders in{" "}
              <Link href="/account/orders" className="text-foreground underline underline-offset-4">
                Order History
              </Link>
              .
            </>
          ) : (
            <>
              {" "}
              Have an account?{" "}
              <Link
                href="/account/sign-in"
                className="text-foreground underline underline-offset-4"
              >
                Sign in
              </Link>{" "}
              for invoices and full history.
            </>
          )}
        </p>
      </div>

      <SectionErrorBoundary sectionTitle="Track Order">
        <TrackOrderForm />
      </SectionErrorBoundary>
    </main>
  );
}
