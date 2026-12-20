import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, formatShortInrFromPaise } from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import { getCustomerForAdmin } from "@/services/admin-customer.service";
import { uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customer Profile | Admin",
};

export default async function AdminCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const parsed = uuidParamSchema.safeParse(await params);
  if (!parsed.success) {
    notFound();
  }

  let customer;
  try {
    customer = await getCustomerForAdmin(parsed.data.id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  const joined = new Date(customer.createdAt).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const updated = new Date(customer.updatedAt).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link
          href="/admin/customers"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Customers
        </Link>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
              {customer.role} Account
            </p>
            <h1 className="mt-1 font-serif text-3xl font-normal text-foreground">
              {customer.name}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">{customer.email}</p>
          </div>

          <div className="flex flex-wrap gap-2 text-[10px] font-medium tracking-[0.1em] uppercase">
            <span className="rounded-sm border border-border bg-card px-2.5 py-1 text-foreground">
              {customer.isActive ? "Active" : "Inactive"}
            </span>
            <span className="rounded-sm border border-border bg-card px-2.5 py-1 text-muted-foreground">
              MFA: {customer.mfaEnabled ? "Enabled" : "Not Enabled"}
            </span>
          </div>
        </div>
      </div>

      <SectionErrorBoundary sectionTitle="Customer Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Total Orders
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {customer.totalOrders}
            </p>
          </div>
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Paid Orders
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {customer.paidOrdersCount}
            </p>
          </div>
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Lifetime Paid Spend
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {formatShortInrFromPaise(customer.lifetimePaidPaise)}
            </p>
          </div>
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Saved Addresses
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {customer.addresses.length}
            </p>
          </div>
        </div>
      </SectionErrorBoundary>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-sm border border-border bg-card p-6 lg:col-span-5">
          <h2 className="mb-4 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Account Details
          </h2>
          <dl className="space-y-3 text-xs">
            <div className="flex justify-between gap-4 border-b border-border pb-2.5">
              <dt className="text-muted-foreground">Account ID</dt>
              <dd className="text-right font-mono text-[11px] break-all text-foreground">
                {customer.id}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-border pb-2.5">
              <dt className="text-muted-foreground">Full Name</dt>
              <dd className="text-right text-foreground">{customer.name}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-border pb-2.5">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="text-right break-all text-foreground">{customer.email}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-border pb-2.5">
              <dt className="text-muted-foreground">Phone</dt>
              <dd className="text-right text-foreground tabular-nums">
                {customer.phone ?? "Not provided"}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-border pb-2.5">
              <dt className="text-muted-foreground">Registered</dt>
              <dd className="text-right text-foreground tabular-nums">{joined}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Last Updated</dt>
              <dd className="text-right text-foreground tabular-nums">{updated}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-sm border border-border bg-card p-6 lg:col-span-7">
          <h2 className="mb-4 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Saved Addresses ({customer.addresses.length})
          </h2>
          {customer.addresses.length === 0 ? (
            <p className="text-xs text-muted-foreground">No saved delivery addresses yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {customer.addresses.map((addr) => (
                <div key={addr.id} className="rounded-sm border border-border bg-background p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-foreground">{addr.fullName}</p>
                    <div className="flex gap-1.5 text-[10px] tracking-[0.08em] uppercase">
                      {addr.label && (
                        <span className="rounded-sm border border-border bg-card px-1.5 py-0.5 text-muted-foreground">
                          {addr.label}
                        </span>
                      )}
                      {addr.isDefault && (
                        <span className="rounded-sm border border-accent/60 bg-card px-1.5 py-0.5 text-accent-text">
                          Default
                        </span>
                      )}
                    </div>
                  </div>
                  <address className="mt-2 space-y-0.5 text-xs leading-relaxed text-muted-foreground not-italic">
                    <p>{addr.line1}</p>
                    {addr.line2 && <p>{addr.line2}</p>}
                    {addr.landmark && <p>Landmark: {addr.landmark}</p>}
                    <p>
                      {addr.city}, {addr.state} &ndash; {addr.postalCode}
                    </p>
                    <p className="tabular-nums">{addr.phone}</p>
                  </address>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <SectionErrorBoundary sectionTitle="Customer Order History">
        <section className="rounded-sm border border-border bg-card p-6">
          <h2 className="mb-4 font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
            Order History ({customer.orders.length})
          </h2>
          {customer.orders.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              This account has not placed any orders yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-border text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  <tr>
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Items</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Fulfillment</th>
                    <th className="py-2 pr-3">Payment</th>
                    <th className="py-2 pr-3">Tracking</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {customer.orders.map((order) => {
                    const placed = new Date(order.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    });
                    return (
                      <tr key={order.id} className="hover:bg-background/60">
                        <td className="py-3 pr-3 font-medium tabular-nums">
                          <Link
                            href={`/admin/orders/${order.id}`}
                            className="text-foreground underline-offset-4 hover:underline"
                          >
                            {order.orderNumber}
                          </Link>
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground tabular-nums">{placed}</td>
                        <td className="py-3 pr-3 text-muted-foreground tabular-nums">
                          {order.itemCount}
                        </td>
                        <td className="py-3 pr-3">
                          <span className="rounded-sm border border-border bg-background px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] uppercase">
                            {order.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-foreground">
                          {ORDER_STATUS_LABELS[order.orderStatus]}
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground">
                          {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground tabular-nums">
                          {order.trackingNumber ?? "—"}
                        </td>
                        <td className="py-3 text-right font-medium text-foreground tabular-nums">
                          {formatShortInrFromPaise(order.totalPaise)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </SectionErrorBoundary>
    </div>
  );
}
