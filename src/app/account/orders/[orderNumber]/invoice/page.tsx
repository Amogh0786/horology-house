import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintInvoiceButton } from "@/components/store/print-invoice-button";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatShortInrFromPaise,
} from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import { getStorePublicConfig } from "@/lib/store-config";
import { getCurrentUser } from "@/services/auth.service";
import { getCustomerOrderByNumber } from "@/services/order.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tax Invoice",
};

export default async function OrderInvoicePage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const user = await getCurrentUser();
  const { orderNumber } = await params;

  if (!user) {
    redirect(
      `/account/sign-in?next=${encodeURIComponent(`/account/orders/${orderNumber}/invoice`)}`,
    );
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

  const issuedDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const cgstPaise = Math.round(order.taxPaise / 2);
  const sgstPaise = order.taxPaise - cgstPaise;
  const addr = order.shippingAddress;
  const store = getStorePublicConfig();

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link
          href={`/account/orders/${order.orderNumber}`}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Order {order.orderNumber}
        </Link>
        <PrintInvoiceButton order={order} storeConfig={store} />
      </div>

      <article className="rounded-sm border border-border bg-card p-6 sm:p-10 print:border-none print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
          <div>
            <p className="font-serif text-xl tracking-[0.14em] text-foreground uppercase">
              {store.storeName}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {store.legalAddress}
              {store.gstin && (
                <>
                  <br />
                  GSTIN: {store.gstin}
                </>
              )}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Tax Invoice
            </p>
            <h1 className="mt-1 font-serif text-2xl font-normal text-foreground tabular-nums">
              {order.orderNumber}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">Issued {issuedDate}</p>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-6 border-b border-border py-6 sm:grid-cols-2">
          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Bill &amp; Ship To
            </h2>
            <address className="mt-2 space-y-0.5 text-xs leading-relaxed text-foreground not-italic">
              <p className="font-medium">{addr.fullName}</p>
              <p>{addr.line1}</p>
              {addr.line2 && <p>{addr.line2}</p>}
              <p>
                {addr.city}, {addr.state} {addr.postalCode}
              </p>
              <p>{addr.countryCode}</p>
            </address>
          </div>

          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Payment &amp; Dispatch Details
            </h2>
            <dl className="mt-2 space-y-1 text-xs text-foreground">
              <div>
                <dt className="inline text-muted-foreground">Method: </dt>
                <dd className="inline">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</dd>
              </div>
              <div>
                <dt className="inline text-muted-foreground">Status: </dt>
                <dd className="inline">{PAYMENT_STATUS_LABELS[order.paymentStatus]}</dd>
              </div>
              {order.courierName && (
                <div>
                  <dt className="inline text-muted-foreground">Courier: </dt>
                  <dd className="inline">{order.courierName}</dd>
                </div>
              )}
              {order.trackingNumber && (
                <div>
                  <dt className="inline text-muted-foreground">AWB: </dt>
                  <dd className="inline tabular-nums">{order.trackingNumber}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border bg-background">
                <th className="px-3 py-3 text-left text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
                  Description
                </th>
                <th className="px-3 py-3 text-right text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
                  Qty
                </th>
                <th className="px-3 py-3 text-right text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
                  Unit Price
                </th>
                <th className="px-3 py-3 text-right text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-4">
                    <p className="font-medium text-foreground">{item.watchTitleSnapshot}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      SKU: {item.skuSnapshot} &middot; Ref: {item.referenceNumber} &middot; HSN:
                      9101
                    </p>
                  </td>
                  <td className="px-3 py-4 text-right text-foreground tabular-nums">
                    {item.quantity}
                  </td>
                  <td className="px-3 py-4 text-right text-foreground tabular-nums">
                    {formatShortInrFromPaise(item.unitPricePaise)}
                  </td>
                  <td className="px-3 py-4 text-right font-medium text-foreground tabular-nums">
                    {formatShortInrFromPaise(item.lineTotalPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Taxable Value (Ex-GST)</dt>
              <dd className="text-foreground tabular-nums">
                {formatShortInrFromPaise(order.subtotalPaise)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">CGST (9%)</dt>
              <dd className="text-foreground tabular-nums">{formatShortInrFromPaise(cgstPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">SGST (9%)</dt>
              <dd className="text-foreground tabular-nums">{formatShortInrFromPaise(sgstPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Insured Shipping</dt>
              <dd className="text-foreground">
                {order.shippingPaise === 0
                  ? "Complimentary"
                  : formatShortInrFromPaise(order.shippingPaise)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-foreground pt-3 text-base font-medium text-foreground">
              <dt>Grand Total (INR)</dt>
              <dd className="tabular-nums">{formatShortInrFromPaise(order.totalPaise)}</dd>
            </div>
          </dl>
        </div>

        <footer className="mt-10 border-t border-border pt-4 text-xs text-muted-foreground">
          This is a computer-generated tax invoice issued by {store.storeName}. Original stamped
          manufacturer guarantee cards accompany every timepiece inside the sealed presentation box.
        </footer>
      </article>
    </main>
  );
}
