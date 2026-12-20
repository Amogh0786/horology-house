import type { Metadata } from "next";
import Link from "next/link";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { formatShortInrFromPaise } from "@/lib/catalog";
import { listCustomersForAdmin } from "@/services/admin-customer.service";
import { adminCustomerListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customers | Admin",
};

function buildPageHref(params: {
  q?: string;
  role: "all" | "CUSTOMER" | "ADMIN";
  status: "all" | "active" | "inactive";
  page: number;
}): string {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.role !== "all") qs.set("role", params.role);
  if (params.status !== "all") qs.set("status", params.status);
  if (params.page > 1) qs.set("page", String(params.page));
  const encoded = qs.toString();
  return encoded ? `/admin/customers?${encoded}` : "/admin/customers";
}

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const parsedResult = adminCustomerListQuerySchema.safeParse({
    q: typeof sp.q === "string" && sp.q.trim() ? sp.q.trim() : undefined,
    role:
      typeof sp.role === "string" && ["all", "CUSTOMER", "ADMIN"].includes(sp.role)
        ? sp.role
        : "all",
    status:
      typeof sp.status === "string" && ["all", "active", "inactive"].includes(sp.status)
        ? sp.status
        : "all",
    page: typeof sp.page === "string" ? sp.page : 1,
    pageSize: 25,
  });

  const query = parsedResult.success
    ? parsedResult.data
    : { role: "all" as const, status: "all" as const, page: 1, pageSize: 25 };

  const data = await listCustomersForAdmin(query);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="border-b border-border pb-5">
        <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          Account Directory ({data.total})
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal text-foreground">
          Registered Customers
        </h1>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Every account registered on Horology House, including saved addresses and order history.
          Password hashes and MFA secrets are never exposed.
        </p>
      </div>

      <form
        method="GET"
        action="/admin/customers"
        className="flex flex-wrap items-end gap-3 rounded-sm border border-border bg-card p-4"
      >
        <div className="min-w-[200px] flex-1">
          <label
            htmlFor="cust-q"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Search
          </label>
          <input
            id="cust-q"
            name="q"
            type="search"
            defaultValue={query.q ?? ""}
            placeholder="Name, email, or phone..."
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="cust-role"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Role
          </label>
          <select
            id="cust-role"
            name="role"
            defaultValue={query.role}
            className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="all">All Roles</option>
            <option value="CUSTOMER">Customers</option>
            <option value="ADMIN">Admins</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="cust-status"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Status
          </label>
          <select
            id="cust-status"
            name="status"
            defaultValue={query.status}
            className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <button
          type="submit"
          className="inline-flex h-9 items-center rounded-sm border border-border bg-background px-4 text-[11px] font-medium tracking-[0.12em] text-foreground uppercase hover:bg-muted"
        >
          Filter
        </button>

        {(query.q || query.role !== "all" || query.status !== "all") && (
          <Link
            href="/admin/customers"
            className="inline-flex h-9 items-center px-2 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Clear
          </Link>
        )}
      </form>

      <SectionErrorBoundary sectionTitle="Customers List">
        <div className="overflow-x-auto rounded-sm border border-border bg-card">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-border bg-background text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3">Account</th>
                <th className="px-3 py-3">Phone</th>
                <th className="px-3 py-3">Role</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Addresses</th>
                <th className="px-3 py-3 text-right">Orders</th>
                <th className="px-3 py-3 text-right">Paid Spend</th>
                <th className="px-3 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">
                    No accounts matched the active filters.
                  </td>
                </tr>
              ) : (
                data.items.map((customer) => {
                  const joined = new Date(customer.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  });
                  return (
                    <tr key={customer.id} className="hover:bg-background/60">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/customers/${customer.id}`}
                          className="font-medium text-foreground underline-offset-4 hover:underline"
                        >
                          {customer.name}
                        </Link>
                        <p className="text-[11px] text-muted-foreground">{customer.email}</p>
                      </td>
                      <td className="px-3 py-3 text-muted-foreground tabular-nums">
                        {customer.phone ?? "—"}
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded-sm border border-border bg-background px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] uppercase">
                          {customer.role}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-foreground">
                        {customer.isActive ? "Active" : "Inactive"}
                      </td>
                      <td className="px-3 py-3 text-right text-muted-foreground tabular-nums">
                        {customer.addressCount}
                      </td>
                      <td className="px-3 py-3 text-right text-foreground tabular-nums">
                        {customer.orderCount}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-foreground tabular-nums">
                        {formatShortInrFromPaise(customer.lifetimePaidPaise)}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground tabular-nums">{joined}</td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/customers/${customer.id}`}
                          className="inline-flex h-7 items-center rounded-sm border border-border bg-background px-2.5 text-[11px] font-medium text-foreground hover:bg-muted"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionErrorBoundary>

      {data.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <p className="tabular-nums">
            Page {data.page} of {data.totalPages} ({data.total} accounts)
          </p>
          <div className="flex gap-2">
            {data.page > 1 && (
              <Link
                href={buildPageHref({
                  q: query.q,
                  role: query.role,
                  status: query.status,
                  page: data.page - 1,
                })}
                className="inline-flex h-8 items-center rounded-sm border border-border bg-card px-3 text-foreground hover:bg-muted"
              >
                Previous
              </Link>
            )}
            {data.page < data.totalPages && (
              <Link
                href={buildPageHref({
                  q: query.q,
                  role: query.role,
                  status: query.status,
                  page: data.page + 1,
                })}
                className="inline-flex h-8 items-center rounded-sm border border-border bg-card px-3 text-foreground hover:bg-muted"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
