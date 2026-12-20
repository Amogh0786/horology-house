import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND_DIRECTORY } from "@/lib/catalog";
import { getCatalogFacets } from "@/services/watch.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Authorized Brands",
  description:
    "Explore Swiss and Japanese watchmakers available at Horology House with manufacturer-backed warranties.",
};

export default async function BrandsPage() {
  const facets = await getCatalogFacets();
  const countMap = new Map(facets.brands.map((b) => [b.value, b.count]));

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mb-10 border-b border-border pb-6">
        <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Maison Directory
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal text-foreground sm:text-4xl">
          Authorized Brands
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Six watchmaking houses selected for in-house movement engineering, serviceability, and
          enduring reference lineage.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {BRAND_DIRECTORY.map((brand) => {
          const count = countMap.get(brand.name) ?? 0;
          return (
            <article
              key={brand.name}
              className="flex flex-col rounded-sm border border-border bg-card p-6 transition-colors hover:border-foreground/40"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-serif text-2xl font-normal text-foreground">{brand.name}</h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Est. {brand.founded}
                </span>
              </div>
              <p className="mt-1 text-[11px] font-medium tracking-[0.12em] text-accent-text uppercase">
                {brand.origin}
              </p>
              <p className="mt-4 flex-1 text-xs leading-relaxed text-muted-foreground">
                {brand.note}
              </p>
              <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {count} {count === 1 ? "reference" : "references"} in catalog
                </span>
                <Link
                  href={`/watches?brand=${encodeURIComponent(brand.name)}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.1em] text-foreground uppercase hover:underline hover:decoration-accent hover:underline-offset-4"
                >
                  Explore
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
