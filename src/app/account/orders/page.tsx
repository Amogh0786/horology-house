import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { SignOutButton } from "@/components/store/sign-out-button";
import { buttonVariants } from "@/components/ui/button";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, formatShortInrFromPaise } from "@/lib/catalog";
import { getCurrentUser } from "@/services/auth.service";
import { listCustomerOrders } from "@/services/order.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Orders",
  description: "Review your Horology House orders, shipment status, and GST tax invoices.",
};

export default async function AccountOrdersPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/account/sign-in?next=/account/orders");
  }

  const orders = await listCustomerOrders(user.id);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Client Account &middot; {user.email}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-normal text-foreground sm:text-4xl">
            Order History
          </h1>
        </div>
        <SignOutButton />
      </div>

      <SectionErrorBoundary sectionTitle="Order History">
        {orders.length === 0 ? (
          <div className="mt-10 rounded-sm border border-border bg-card px-6 py-16 text-center">
            <h2 className="font-serif text-2xl font-normal text-foreground">No orders yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
              When you place an order, its fulfillment timeline and downloadable invoice will appear
              here.
            </p>
            <Link
              href="/watches"
              className={buttonVariants({ variant: "outline", size: "sm", className: "mt-6" })}
            >
              Browse Timepieces
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-5">
            {orders.map((order) => {
              const placedDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              });
              const firstItem = order.items[0];
              return (
                <article
                  key={order.id}
                  className="rounded-sm border border-border bg-card p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                    <div className="flex flex-wrap gap-x-8 gap-y-2 text-xs">
                      <div>
                        <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                          Order Number
                        </p>
                        <p className="mt-1 font-medium text-foreground tabular-nums">
                          {order.orderNumber}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                          Placed On
                        </p>
                        <p className="mt-1 text-foreground">{placedDate}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                          Total
                        </p>
                        <p className="mt-1 font-medium text-foreground tabular-nums">
                          {formatShortInrFromPaise(order.totalPaise)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-[10px] font-medium tracking-[0.1em] uppercase">
                      <span className="rounded-sm border border-border bg-background px-2.5 py-1 text-foreground">
                        {ORDER_STATUS_LABELS[order.orderStatus]}
                      </span>
                      <span className="rounded-sm border border-border bg-background px-2.5 py-1 text-muted-foreground">
                        {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </span>
                    </div>
                  </div>

                  {firstItem && (
                    <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-4">
                        <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-sm border border-border bg-studio">
                          <Image
                            src={firstItem.thumbnailUrl}
                            alt={firstItem.thumbnailAlt}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                            {firstItem.watchBrand}
                          </p>
                          <p className="font-serif text-base text-foreground">
                            {firstItem.watchTitleSnapshot}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                            SKU {firstItem.skuSnapshot} &middot; Qty {firstItem.quantity}
                            {order.items.length > 1 ? ` (+${order.items.length - 1} more)` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={`/account/orders/${order.orderNumber}/invoice`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          Invoice
                        </Link>
                        <Link
                          href={`/account/orders/${order.orderNumber}`}
                          className={buttonVariants({ size: "sm" })}
                        >
                          View Details
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </SectionErrorBoundary>
    </main>
  );
}
