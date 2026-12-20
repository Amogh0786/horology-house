import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { OrderTimeline } from "@/components/store/order-timeline";
import { buttonVariants } from "@/components/ui/button";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatShortInrFromPaise,
} from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import { getCurrentUser } from "@/services/auth.service";
import { getCustomerOrderByNumber } from "@/services/order.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Detail",
};

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const user = await getCurrentUser();
  const { orderNumber } = await params;

  if (!user) {
    redirect(`/account/sign-in?next=${encodeURIComponent(`/account/orders/${orderNumber}`)}`);
  }

  let order;
  try {
    order = await getCustomerOrderByNumber(orderNumber, user.id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  const placedDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const addr = order.shippingAddress;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <Link
        href="/account/orders"
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Order History
      </Link>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Order placed {placedDate}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-normal text-foreground tabular-nums">
            {order.orderNumber}
          </h1>
          <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-medium tracking-[0.1em] uppercase">
            <span className="rounded-sm border border-border bg-card px-2.5 py-1 text-foreground">
              Fulfillment: {ORDER_STATUS_LABELS[order.orderStatus]}
            </span>
            <span className="rounded-sm border border-border bg-card px-2.5 py-1 text-muted-foreground">
              Payment: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
            </span>
          </div>
        </div>

        <Link
          href={`/account/orders/${order.orderNumber}/invoice`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          Tax Invoice
        </Link>
      </div>

      <SectionErrorBoundary sectionTitle="Order Timeline">
        <section className="mt-8 rounded-sm border border-border bg-card p-6">
          <h2 className="mb-5 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Fulfillment Timeline
          </h2>
          <OrderTimeline status={order.orderStatus} />
          {(order.courierName || order.trackingNumber) && (
            <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2 border-t border-border pt-4 text-xs">
              <div>
                <span className="text-muted-foreground">Courier: </span>
                <span className="font-medium text-foreground">{order.courierName ?? "—"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Tracking AWB: </span>
                <span className="font-medium text-foreground tabular-nums">
                  {order.trackingNumber ?? "—"}
                </span>
              </div>
            </div>
          )}
        </section>
      </SectionErrorBoundary>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Items */}
        <section className="rounded-sm border border-border bg-card p-6 lg:col-span-8">
          <h2 className="mb-4 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Timepieces
          </h2>
          <ul className="divide-y divide-border">
            {order.items.map((item) => (
              <li key={item.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                <Link
                  href={`/watches/${item.watchSlug}`}
                  className="relative h-24 w-20 shrink-0 overflow-hidden rounded-sm border border-border bg-studio"
                >
                  <Image
                    src={item.thumbnailUrl}
                    alt={item.thumbnailAlt}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </Link>
                <div className="flex flex-1 flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      {item.watchBrand}
                    </p>
                    <Link
                      href={`/watches/${item.watchSlug}`}
                      className="font-serif text-base text-foreground hover:underline"
                    >
                      {item.watchTitleSnapshot}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      Ref. {item.referenceNumber} &middot; SKU {item.skuSnapshot}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      Qty {item.quantity} &times; {formatShortInrFromPaise(item.unitPricePaise)}
                    </p>
                  </div>
                  <p className="text-sm font-medium text-foreground tabular-nums">
                    {formatShortInrFromPaise(item.lineTotalPaise)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Summary & Shipping Address */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="rounded-sm border border-border bg-card p-6">
            <h2 className="mb-4 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Payment Summary
            </h2>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Taxable Base</dt>
                <dd className="text-foreground tabular-nums">
                  {formatShortInrFromPaise(order.subtotalPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">GST (18%)</dt>
                <dd className="text-foreground tabular-nums">
                  {formatShortInrFromPaise(order.taxPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Insured Shipping</dt>
                <dd className="text-foreground">
                  {order.shippingPaise === 0
                    ? "Complimentary"
                    : formatShortInrFromPaise(order.shippingPaise)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-border pt-2.5 text-sm font-medium text-foreground">
                <dt>Total Paid</dt>
                <dd className="tabular-nums">{formatShortInrFromPaise(order.totalPaise)}</dd>
              </div>
            </dl>
            <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
              {PAYMENT_METHOD_LABELS[order.paymentMethod]}
            </p>
          </div>

          <div className="rounded-sm border border-border bg-card p-6">
            <h2 className="mb-3 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Delivery Address
            </h2>
            <address className="space-y-0.5 text-xs leading-relaxed text-muted-foreground not-italic">
              <p className="font-medium text-foreground">{addr.fullName}</p>
              <p>{addr.line1}</p>
              {addr.line2 && <p>{addr.line2}</p>}
              <p>
                {addr.city}, {addr.state} {addr.postalCode}
              </p>
              <p>{addr.countryCode}</p>
            </address>
          </div>
        </aside>
      </div>
    </main>
  );
}
