import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { PdpActions } from "@/components/store/pdp-actions";
import { WatchCard } from "@/components/store/watch-card";
import { WatchGallery } from "@/components/store/watch-gallery";
import {
  GENDER_LABELS,
  MOVEMENT_LABELS,
  STRAP_LABELS,
  formatShortInrFromPaise,
} from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import { getWatchDetailBySlug } from "@/services/watch.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { watch } = await getWatchDetailBySlug(slug);
    return {
      title: `${watch.brand} ${watch.name} (${watch.referenceNumber})`,
      description: watch.description,
    };
  } catch {
    return { title: "Timepiece Not Found" };
  }
}

export default async function WatchDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let data;
  try {
    data = await getWatchDetailBySlug(slug);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  const { watch, related } = data;
  const hasSavings = watch.mrpPaise > watch.sellingPricePaise;

  const specifications: { label: string; value: string }[] = [
    { label: "Brand", value: watch.brand },
    { label: "Reference Number", value: watch.referenceNumber },
    { label: "SKU", value: watch.sku },
    { label: "Movement", value: MOVEMENT_LABELS[watch.movement] },
    ...(watch.caliber ? [{ label: "Caliber", value: watch.caliber }] : []),
    ...(watch.powerReserveHours !== null
      ? [{ label: "Power Reserve", value: `${watch.powerReserveHours} hours` }]
      : []),
    {
      label: "Case Diameter",
      value: `${watch.caseSizeMm.toFixed(1).replace(/\.0$/, "")} mm`,
    },
    ...(watch.caseMaterial ? [{ label: "Case Material", value: watch.caseMaterial }] : []),
    { label: "Strap / Bracelet", value: STRAP_LABELS[watch.strapMaterial] },
    ...(watch.crystalType ? [{ label: "Crystal", value: watch.crystalType }] : []),
    ...(watch.dialColor ? [{ label: "Dial Color", value: watch.dialColor }] : []),
    { label: "Water Resistance", value: `${watch.waterResistanceM} m` },
    { label: "Category", value: GENDER_LABELS[watch.gender] },
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6 sm:py-12 lg:px-8 lg:pb-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="hover:text-foreground">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/watches" className="hover:text-foreground">
              Collections
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href={`/watches?brand=${encodeURIComponent(watch.brand)}`}
              className="hover:text-foreground"
            >
              {watch.brand}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-foreground" aria-current="page">
            {watch.referenceNumber}
          </li>
        </ol>
      </nav>

      {/* Main Two-Column PDP */}
      <SectionErrorBoundary sectionTitle="Timepiece Details">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <WatchGallery images={watch.images} title={`${watch.brand} ${watch.name}`} />
          </div>

          <div className="lg:col-span-6">
            <div className="border-b border-border pb-6">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-accent-text uppercase">
                <Link
                  href={`/watches?brand=${encodeURIComponent(watch.brand)}`}
                  className="hover:underline hover:underline-offset-4"
                >
                  {watch.brand}
                </Link>
              </p>
              <h1 className="mt-2 font-serif text-3xl leading-tight font-normal text-foreground sm:text-4xl">
                {watch.name}
              </h1>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span>Ref. {watch.referenceNumber}</span>
                <span aria-hidden="true">&middot;</span>
                <span>SKU {watch.sku}</span>
              </div>

              <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-2xl font-medium text-foreground tabular-nums">
                  {formatShortInrFromPaise(watch.sellingPricePaise)}
                </span>
                {hasSavings && (
                  <span className="text-sm text-muted-foreground tabular-nums line-through">
                    MRP {formatShortInrFromPaise(watch.mrpPaise)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Inclusive of all taxes (18% GST) &middot; Complimentary insured delivery
              </p>
            </div>

            <p className="py-6 text-sm leading-relaxed text-foreground/90">{watch.description}</p>

            <PdpActions
              watchId={watch.id}
              watchTitle={`${watch.brand} ${watch.name}`}
              sellingPricePaise={watch.sellingPricePaise}
              stockQty={watch.stockQty}
              stockStatus={watch.stockStatus}
            />
          </div>
        </div>
      </SectionErrorBoundary>

      {/* Structured Horology Specification Table */}
      <section className="mt-16 border-t border-border pt-12">
        <SectionErrorBoundary sectionTitle="Horology Specifications">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                Technical Sheet
              </p>
              <h2 className="mt-2 font-serif text-2xl font-normal text-foreground">
                Horology Specifications
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Manufacturer-verified dimensions, caliber architecture, and water-resistance ratings
                for reference {watch.referenceNumber}.
              </p>
            </div>

            <div className="lg:col-span-8">
              <div className="overflow-hidden rounded-sm border border-border bg-card">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">
                    Specifications for {watch.brand} {watch.name} ({watch.referenceNumber})
                  </caption>
                  <tbody className="divide-y divide-border">
                    {specifications.map((row) => (
                      <tr key={row.label}>
                        <th
                          scope="row"
                          className="w-2/5 bg-background px-4 py-3 text-left text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase sm:px-5"
                        >
                          {row.label}
                        </th>
                        <td className="px-4 py-3 text-xs text-foreground tabular-nums sm:px-5 sm:text-sm">
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </SectionErrorBoundary>
      </section>

      {/* Related Timepieces */}
      {related.length > 0 && (
        <section className="mt-16 border-t border-border pt-12">
          <SectionErrorBoundary sectionTitle="Related Timepieces">
            <div className="flex items-end justify-between gap-4 pb-6">
              <div>
                <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                  Further Reading &amp; Viewing
                </p>
                <h2 className="mt-2 font-serif text-2xl font-normal text-foreground">
                  Related Timepieces
                </h2>
              </div>
              <Link
                href="/watches"
                className="text-xs font-medium tracking-[0.12em] text-foreground uppercase hover:underline hover:decoration-accent hover:underline-offset-4"
              >
                View All
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
              {related.map((item) => (
                <WatchCard key={item.id} watch={item} />
              ))}
            </div>
          </SectionErrorBoundary>
        </section>
      )}
    </main>
  );
}
