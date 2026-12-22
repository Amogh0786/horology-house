import type { Metadata } from "next";
import Link from "next/link";
import { AdminInventoryManager } from "@/components/admin/admin-inventory-manager";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { getInventoryTrackerForAdmin } from "@/services/admin-inventory.service";
import { adminInventoryListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inventory Tracker | Admin",
};

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const parsed = adminInventoryListQuerySchema.safeParse({
    q: typeof sp.q === "string" && sp.q.trim() ? sp.q.trim() : undefined,
    brand: typeof sp.brand === "string" && sp.brand.trim() ? sp.brand.trim() : undefined,
    stockStatus:
      typeof sp.stockStatus === "string" &&
      ["all", "in_stock", "low_stock", "out_of_stock"].includes(sp.stockStatus)
        ? sp.stockStatus
        : "all",
    status:
      typeof sp.status === "string" && ["all", "active", "archived"].includes(sp.status)
        ? sp.status
        : "active",
    page: typeof sp.page === "string" ? sp.page : 1,
    pageSize: 50,
  });

  const query = parsed.success
    ? parsed.data
    : {
        stockStatus: "all" as const,
        status: "active" as const,
        page: 1,
        pageSize: 50,
      };

  const data = await getInventoryTrackerForAdmin(query);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Live Stock Control ({data.total})
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-foreground">
            Inventory Tracker
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs text-muted-foreground">
            Stock deducts automatically on confirmed online and COD orders. Record walk-in shop
            sales, supplier restocks, or physical counts atomically below.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/catalog"
            className="inline-flex h-9 items-center rounded-sm border border-border bg-card px-4 text-[11px] font-medium tracking-[0.12em] text-foreground uppercase hover:bg-muted"
          >
            Prices &amp; Photos
          </Link>
          <Link
            href="/admin/catalog/new"
            className="inline-flex h-9 items-center rounded-sm bg-foreground px-4 text-[11px] font-medium tracking-[0.12em] text-background uppercase hover:opacity-90"
          >
            + Add New Model
          </Link>
        </div>
      </div>

      <SectionErrorBoundary sectionTitle="Inventory Tracker">
        <AdminInventoryManager
          key={`${query.q ?? ""}|${query.brand ?? ""}|${query.stockStatus}|${query.status}|${data.page}`}
          initialItems={data.items}
          initialSummary={data.summary}
          initialMovements={data.movements}
          brands={data.brands}
          currentQuery={query.q ?? ""}
          currentBrand={query.brand ?? ""}
          currentStockStatus={query.stockStatus}
          currentStatus={query.status}
        />
      </SectionErrorBoundary>
    </div>
  );
}
