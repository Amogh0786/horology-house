import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminOrderDetailActions } from "@/components/admin/admin-order-detail-actions";
import { SectionErrorBoundary } from "@/components/error-boundary";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatShortInrFromPaise,
} from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import { getOrderForAdmin } from "@/services/admin.service";
import { uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Detail | Admin",
};

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const parsed = uuidParamSchema.safeParse(await params);
  if (!parsed.success) {
    notFound();
  }

  let order;
  try {
    order = await getOrderForAdmin(parsed.data.id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <Link
            href="/admin/orders"
            className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase hover:text-foreground"
          >
            &larr; Back to Orders
          </Link>
          <h1 className="mt-2 font-serif text-3xl font-normal text-foreground tabular-nums">
            {order.orderNumber}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {PAYMENT_METHOD_LABELS[order.paymentMethod]} &middot; Placed{" "}
            {new Date(order.createdAt).toLocaleString("en-IN")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[10px] font-medium tracking-[0.1em] uppercase">
          <span className="rounded-sm border border-border bg-card px-2.5 py-1 text-foreground">
            {ORDER_STATUS_LABELS[order.orderStatus]}
          </span>
          <span className="rounded-sm border border-accent/60 bg-card px-2.5 py-1 text-accent-text">
            {PAYMENT_STATUS_LABELS[order.paymentStatus]}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-sm border border-border bg-card p-5 text-xs">
          <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Client &amp; Delivery Address
          </h2>
          <p className="mt-3 font-medium text-foreground">{order.customer.name}</p>
          <p className="text-muted-foreground">{order.customer.email}</p>
          {order.shippingAddress.phone && (
            <p className="text-muted-foreground tabular-nums">{order.shippingAddress.phone}</p>
          )}
          <div className="mt-3 border-t border-border pt-3 text-muted-foreground">
            <p className="text-foreground">{order.shippingAddress.fullName}</p>
            <p>
              {order.shippingAddress.line1}
              {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ""}
            </p>
            <p>
              {order.shippingAddress.city}, {order.shippingAddress.state} &ndash;{" "}
              {order.shippingAddress.postalCode}
            </p>
          </div>
        </section>

        <section className="rounded-sm border border-border bg-card p-5 text-xs">
          <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Payment References &amp; Totals
          </h2>
          <dl className="mt-3 space-y-1.5">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal (ex-GST)</dt>
              <dd className="tabular-nums">{formatShortInrFromPaise(order.subtotalPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">GST (18%)</dt>
              <dd className="tabular-nums">{formatShortInrFromPaise(order.taxPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd className="tabular-nums">{formatShortInrFromPaise(order.shippingPaise)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-sm font-medium text-foreground">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatShortInrFromPaise(order.totalPaise)}</dd>
            </div>
            {order.razorpayOrderId && (
              <div className="flex justify-between pt-2 text-[11px]">
                <dt className="text-muted-foreground">Razorpay Order</dt>
                <dd className="font-mono text-foreground">{order.razorpayOrderId}</dd>
              </div>
            )}
            {order.razorpayPaymentId && (
              <div className="flex justify-between text-[11px]">
                <dt className="text-muted-foreground">Razorpay Payment</dt>
                <dd className="font-mono text-foreground">{order.razorpayPaymentId}</dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <section className="rounded-sm border border-border bg-card p-5">
        <h2 className="mb-4 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Snapshotted Order Items ({order.items.length})
        </h2>
        <ul className="divide-y divide-border">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
              <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-sm border border-border bg-studio">
                <Image
                  src={item.thumbnailUrl}
                  alt={item.watchTitleSnapshot}
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              </div>
              <div className="flex-1 text-xs">
                <p className="font-medium text-foreground">{item.watchTitleSnapshot}</p>
                <p className="text-muted-foreground tabular-nums">
                  SKU {item.skuSnapshot} &middot; Qty {item.quantity} &times;{" "}
                  {formatShortInrFromPaise(item.unitPricePaise)}
                </p>
              </div>
              <p className="text-xs font-medium text-foreground tabular-nums">
                {formatShortInrFromPaise(item.lineTotalPaise)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <SectionErrorBoundary sectionTitle="Order Actions">
        <AdminOrderDetailActions initialOrder={order} />
      </SectionErrorBoundary>

      <SectionErrorBoundary sectionTitle="Payment Event Audit Trail">
        <section className="rounded-sm border border-border bg-card p-6">
          <h2 className="mb-4 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Immutable PaymentEvent Audit Trail ({order.paymentEvents.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-border text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                <tr>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Status Change</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2">Payload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {order.paymentEvents.map((ev) => (
                  <tr key={ev.id} className="align-top">
                    <td className="py-3 pr-3 whitespace-nowrap text-muted-foreground tabular-nums">
                      {new Date(ev.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-foreground">{ev.source}</td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-foreground">{ev.eventType}</p>
                      {ev.providerEventId && (
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {ev.providerEventId}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-muted-foreground">
                      {ev.previousPaymentStatus ?? "—"} &rarr; {ev.newPaymentStatus ?? "—"}
                    </td>
                    <td className="py-3 pr-3 tabular-nums">
                      {ev.amountPaise !== null ? formatShortInrFromPaise(ev.amountPaise) : "—"}
                    </td>
                    <td className="py-3">
                      <details>
                        <summary className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">
                          Inspect
                        </summary>
                        <pre className="mt-1.5 max-w-xs overflow-x-auto rounded-sm border border-border bg-background p-2 font-mono text-[10px] text-foreground">
                          {JSON.stringify(ev.payload, null, 2)}
                        </pre>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </SectionErrorBoundary>
    </div>
  );
}
