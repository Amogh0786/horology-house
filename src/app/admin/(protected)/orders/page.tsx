import type { Metadata } from "next";
import Link from "next/link";
import { AdminOrdersFilters } from "@/components/admin/admin-orders-filters";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, formatShortInrFromPaise } from "@/lib/catalog";
import { listOrdersForAdmin } from "@/services/admin.service";
import { adminOrderListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Orders & Payments | Admin",
};

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const parsedResult = adminOrderListQuerySchema.safeParse({
    q: typeof sp.q === "string" && sp.q.trim() ? sp.q.trim() : undefined,
    paymentMethod:
      typeof sp.paymentMethod === "string" && ["ONLINE", "COD"].includes(sp.paymentMethod)
        ? sp.paymentMethod
        : undefined,
    orderStatus: typeof sp.orderStatus === "string" && sp.orderStatus ? sp.orderStatus : undefined,
    paymentStatus:
      typeof sp.paymentStatus === "string" && sp.paymentStatus ? sp.paymentStatus : undefined,
    page: typeof sp.page === "string" ? sp.page : 1,
    pageSize: 25,
  });

  const query = parsedResult.success ? parsedResult.data : { page: 1, pageSize: 25 };

  const data = await listOrdersForAdmin(query);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="border-b border-border pb-5">
        <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          Order &amp; Payment Manager ({data.total})
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal text-foreground">
          Orders &amp; Settlements
        </h1>
      </div>

      <AdminOrdersFilters
        currentQ={query.q ?? ""}
        currentMethod={query.paymentMethod ?? ""}
        currentOrderStatus={query.orderStatus ?? ""}
        currentPaymentStatus={query.paymentStatus ?? ""}
      />

      <SectionErrorBoundary sectionTitle="Orders List">
        <div className="overflow-x-auto rounded-sm border border-border bg-card">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-border bg-background text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Client</th>
                <th className="px-3 py-3">Method</th>
                <th className="px-3 py-3">Fulfillment</th>
                <th className="px-3 py-3">Payment</th>
                <th className="px-3 py-3">Tracking</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    No orders matched the active filters.
                  </td>
                </tr>
              ) : (
                data.items.map((order) => {
                  const placed = new Date(order.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  });
                  return (
                    <tr key={order.id} className="hover:bg-background/60">
                      <td className="px-4 py-3 font-medium tabular-nums">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="text-foreground underline-offset-4 hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{placed}</td>
                      <td className="px-3 py-3">
                        <p className="text-foreground">{order.customer.name}</p>
                        <p className="text-[11px] text-muted-foreground">{order.customer.email}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded-sm border border-border bg-background px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] uppercase">
                          {order.paymentMethod}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-foreground">
                        {ORDER_STATUS_LABELS[order.orderStatus]}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground tabular-nums">
                        {order.trackingNumber ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-foreground tabular-nums">
                        {formatShortInrFromPaise(order.totalPaise)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionErrorBoundary>
    </div>
  );
}
