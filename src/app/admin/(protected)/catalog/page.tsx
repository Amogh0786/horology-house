import type { Metadata } from "next";
import Link from "next/link";
import { AdminCatalogTable } from "@/components/admin/admin-catalog-table";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { listWatchesForAdmin } from "@/services/admin.service";
import { adminWatchListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Catalog Manager | Admin",
};

export default async function AdminCatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const parsed = adminWatchListQuerySchema.parse({
    q: typeof sp.q === "string" && sp.q.trim() ? sp.q.trim() : undefined,
    brand: typeof sp.brand === "string" && sp.brand.trim() ? sp.brand.trim() : undefined,
    status:
      typeof sp.status === "string" && ["all", "active", "archived"].includes(sp.status)
        ? sp.status
        : "all",
    page: typeof sp.page === "string" ? sp.page : 1,
    pageSize: 50,
  });

  const data = await listWatchesForAdmin(parsed);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Catalog Manager ({data.total})
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-foreground">Timepieces</h1>
        </div>
        <Link
          href="/admin/catalog/new"
          className="inline-flex h-9 items-center rounded-sm bg-foreground px-4 text-[11px] font-medium tracking-[0.12em] text-background uppercase hover:opacity-90"
        >
          Add Timepiece
        </Link>
      </div>

      <SectionErrorBoundary sectionTitle="Catalog Table">
        <AdminCatalogTable
          initialWatches={data.items}
          brands={data.brands}
          currentQuery={parsed.q ?? ""}
          currentBrand={parsed.brand ?? ""}
          currentStatus={parsed.status}
        />
      </SectionErrorBoundary>
    </div>
  );
}
