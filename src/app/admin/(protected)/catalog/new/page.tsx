import type { Metadata } from "next";
import Link from "next/link";
import { AdminWatchForm } from "@/components/admin/watch-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Add Timepiece | Admin",
};

export default function AdminNewWatchPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-border pb-5">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/admin/catalog"
            className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase hover:text-foreground"
          >
            &larr; Back to Catalog
          </Link>
          <Link
            href="/admin/inventory"
            className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase hover:text-foreground"
          >
            &larr; Back to Inventory
          </Link>
        </div>
        <h1 className="mt-2 font-serif text-3xl font-normal text-foreground">Add New Timepiece</h1>
      </div>
      <AdminWatchForm />
    </div>
  );
}
