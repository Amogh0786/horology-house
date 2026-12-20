import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { CatalogBrowser } from "@/components/store/catalog-browser";
import { WATCH_CATEGORY_BY_SLUG, type WatchCategorySlug } from "@/lib/catalog";
import { getCatalogFacets, listWatches } from "@/services/watch.service";
import { watchListQuerySchema } from "@/validators/watch.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Timepiece Collection",
  description:
    "Filter luxury Swiss and Japanese watches by brand, movement, case diameter, strap material, gender, and price range.",
};

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const flattened: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      flattened[key] = value;
    } else if (Array.isArray(value)) {
      flattened[key] = value.join(",");
    }
  }

  const parsedResult = watchListQuerySchema.safeParse(flattened);
  const query = parsedResult.success ? parsedResult.data : watchListQuerySchema.parse({});

  const [initialData, facets] = await Promise.all([listWatches(query), getCatalogFacets()]);

  const categoryMeta =
    query.category && query.category in WATCH_CATEGORY_BY_SLUG
      ? WATCH_CATEGORY_BY_SLUG[query.category as WatchCategorySlug]
      : null;

  const heading = categoryMeta
    ? `${categoryMeta.title} Watches`
    : query.q
      ? `Search: "${query.q}"`
      : "Timepiece Collection";

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="mb-8 border-b border-border pb-6">
        <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Catalog &middot; All Prices Inclusive of GST
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal text-foreground sm:text-4xl">
          {heading}
        </h1>
        {categoryMeta && (
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{categoryMeta.subtitle}</p>
        )}
      </div>

      <SectionErrorBoundary sectionTitle="Timepiece Catalog">
        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-[4/5] animate-pulse rounded-sm bg-muted" />
              ))}
            </div>
          }
        >
          <CatalogBrowser initialData={initialData} facets={facets} />
        </Suspense>
      </SectionErrorBoundary>
    </main>
  );
}
