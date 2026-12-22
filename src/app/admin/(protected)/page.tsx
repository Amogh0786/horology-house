import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, formatShortInrFromPaise } from "@/lib/catalog";
import { getAdminOverview } from "@/services/admin.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Overview",
};

export default async function AdminDashboardPage() {
  const overview = await getAdminOverview();

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Dashboard
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-foreground">Store Operations</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/inventory"
            className="inline-flex h-9 items-center rounded-sm border border-border bg-card px-4 text-[11px] font-medium tracking-[0.12em] text-foreground uppercase hover:bg-muted"
          >
            Inventory Tracker
          </Link>
          <Link
            href="/admin/customers"
            className="inline-flex h-9 items-center rounded-sm border border-border bg-card px-4 text-[11px] font-medium tracking-[0.12em] text-foreground uppercase hover:bg-muted"
          >
            Customers
          </Link>
          <Link
            href="/admin/catalog/new"
            className="inline-flex h-9 items-center rounded-sm bg-foreground px-4 text-[11px] font-medium tracking-[0.12em] text-background uppercase hover:opacity-90"
          >
            Add Timepiece
          </Link>
        </div>
      </div>

      <SectionErrorBoundary sectionTitle="Overview Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Paid Revenue
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {formatShortInrFromPaise(overview.paidRevenuePaise)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
              {overview.paidOrdersCount} paid orders
            </p>
          </div>
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Pending Confirmation
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {overview.pendingConfirmationCount}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">Orders awaiting action</p>
          </div>
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Unpaid COD Orders
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {overview.codUnpaidCount}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">Pending cash collection</p>
          </div>
          <div className="rounded-sm border border-border bg-card p-5">
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Active References
            </p>
            <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
              {overview.totalActiveWatches}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
              {overview.lowStockWatches.length} low-stock alerts
            </p>
          </div>
        </div>
      </SectionErrorBoundary>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-sm border border-border bg-card p-6 lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Recent Orders
            </h2>
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-border text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                <tr>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Fulfillment</th>
                  <th className="py-2 pr-3">Payment</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {overview.recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="py-3 pr-3 font-medium tabular-nums">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="text-foreground underline-offset-4 hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 text-muted-foreground">{order.customerName}</td>
                    <td className="py-3 pr-3 text-muted-foreground">{order.paymentMethod}</td>
                    <td className="py-3 pr-3 text-foreground">
                      {ORDER_STATUS_LABELS[order.orderStatus]}
                    </td>
                    <td className="py-3 pr-3 text-muted-foreground">
                      {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                    </td>
                    <td className="py-3 text-right font-medium text-foreground tabular-nums">
                      {formatShortInrFromPaise(order.totalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-sm border border-border bg-card p-6 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Low Stock Watchlist
            </h2>
            <Link
              href="/admin/inventory"
              className="text-[11px] text-muted-foreground hover:text-foreground"
            >
              Manage Stock
            </Link>
          </div>

          {overview.lowStockWatches.length === 0 ? (
            <p className="text-xs text-muted-foreground">All active references are well stocked.</p>
          ) : (
            <ul className="divide-y divide-border">
              {overview.lowStockWatches.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/catalog/${w.id}`}
                      className="block truncate text-xs font-medium text-foreground hover:underline"
                    >
                      {w.brand} {w.name}
                    </Link>
                    <p className="text-[11px] text-muted-foreground tabular-nums">{w.sku}</p>
                  </div>
                  <span className="shrink-0 rounded-sm border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
                    {w.stockQty} left
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
