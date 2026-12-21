import Image from "next/image";
import Link from "next/link";
import { ArrowRight, FileText, ShieldCheck, Truck, Award } from "lucide-react";
import { SectionErrorBoundary } from "@/components/error-boundary";
import { Reveal } from "@/components/motion/reveal";
import { WatchCard } from "@/components/store/watch-card";
import { buttonVariants } from "@/components/ui/button";
import { BRAND_DIRECTORY, WATCH_CATEGORIES, WATCH_GUIDE_ARTICLES } from "@/lib/catalog";
import { getFeaturedWatches } from "@/services/watch.service";

export const dynamic = "force-dynamic";

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    title: "Factory-Sealed Authenticity",
    body: "Every reference is verified against serial records with original box and papers.",
  },
  {
    icon: Award,
    title: "Stamped Manufacturer Warranty",
    body: "International brand warranty activated on the date of dispatch.",
  },
  {
    icon: Truck,
    title: "Complimentary Insured Dispatch",
    body: "Tamper-evident packaging with full transit insurance and signature delivery.",
  },
  {
    icon: FileText,
    title: "GST Tax Invoice & Returns",
    body: "Itemized invoice with HSN code and 7-day unworn return eligibility.",
  },
] as const;

export default async function HomePage() {
  const featuredWatches = await getFeaturedWatches(8);

  return (
    <main>
      {/* Editorial Full-Bleed Hero */}
      <section className="relative isolate w-full overflow-hidden border-b border-border bg-[#111111]">
        <div className="relative mx-auto min-h-[460px] w-full max-w-[1600px] sm:min-h-[540px] lg:min-h-[600px]">
          <Image
            src="/images/hero-horology.jpg"
            alt="Brushed stainless steel mechanical chronograph resting on dark slate stone"
            fill
            priority
            sizes="100vw"
            className="hh-hero-media object-cover object-[72%_center] sm:object-center"
          />
          {/* Flat dark scrim (no blur, no purple/neon gradient) for crisp AA contrast over left copy */}
          <div className="absolute inset-0 bg-[#111111]/60 lg:bg-[#111111]/35" aria-hidden="true" />
          <div className="relative z-10 mx-auto flex min-h-[460px] max-w-7xl items-center px-4 py-16 sm:min-h-[540px] sm:px-6 lg:min-h-[600px] lg:px-8">
            <div className="max-w-xl bg-[#111111]/55 p-6 sm:p-8 lg:bg-transparent lg:p-0">
              <div className="hh-hero-rule mb-4 h-px w-10 bg-accent" aria-hidden="true" />
              <p
                style={{ "--hh-delay": "90ms" } as React.CSSProperties}
                className="hh-hero-item text-[11px] font-medium tracking-[0.2em] text-[#E6E3DC] uppercase"
              >
                Authorized Horology Retail &middot; India
              </p>
              <h1
                style={{ "--hh-delay": "170ms" } as React.CSSProperties}
                className="hh-hero-item mt-3 font-serif text-3xl leading-[1.12] font-normal text-[#F8F7F4] sm:text-5xl"
              >
                Mechanical precision, verified from source.
              </h1>
              <p
                style={{ "--hh-delay": "250ms" } as React.CSSProperties}
                className="hh-hero-item mt-4 max-w-md text-sm leading-relaxed text-[#E6E3DC]"
              >
                Curated Swiss and Japanese timepieces from Omega, Grand Seiko, Tudor, Longines,
                Cartier, and IWC Schaffhausen. Shipped insured from Bengaluru.
              </p>
              <div
                style={{ "--hh-delay": "330ms" } as React.CSSProperties}
                className="hh-hero-item mt-8 flex flex-wrap gap-3"
              >
                <Link
                  href="/watches"
                  className="inline-flex h-11 items-center justify-center rounded-sm bg-[#F8F7F4] px-6 text-xs font-medium tracking-[0.12em] text-[#111111] uppercase transition-[color,background-color,transform] duration-200 hover:bg-[#E6E3DC] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.985] motion-reduce:transition-none"
                >
                  Explore Timepieces
                </Link>
                <Link
                  href="/brands"
                  className="inline-flex h-11 items-center justify-center rounded-sm border border-[#E6E3DC] bg-transparent px-6 text-xs font-medium tracking-[0.12em] text-[#F8F7F4] uppercase transition-[color,background-color,transform] duration-200 hover:bg-[#F8F7F4] hover:text-[#111111] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.985] motion-reduce:transition-none"
                >
                  View Brands
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Brand Strip */}
      <section aria-label="Featured brands" className="border-b border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {BRAND_DIRECTORY.map((brand, idx) => (
              <li key={brand.name}>
                <Reveal delayMs={idx * 45}>
                  <Link
                    href={`/watches?brand=${encodeURIComponent(brand.name)}`}
                    className="hh-nav-link flex h-12 items-center justify-center rounded-sm border border-transparent px-3 text-center font-serif text-sm tracking-[0.06em] text-foreground transition-colors hover:border-border hover:bg-background"
                  >
                    {brand.name}
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Curated Category Grid */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionErrorBoundary sectionTitle="Curated Categories">
          <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                By Discipline
              </p>
              <h2 className="mt-2 font-serif text-2xl font-normal text-foreground sm:text-3xl">
                Curated Categories
              </h2>
            </div>
            <Link
              href="/watches"
              className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.12em] text-foreground uppercase hover:underline hover:decoration-accent hover:underline-offset-4"
            >
              Browse All 16 References
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {WATCH_CATEGORIES.map((category, idx) => (
              <Reveal key={category.slug} delayMs={idx * 70}>
                <Link
                  href={`/watches?category=${category.slug}`}
                  className="group flex h-full flex-col rounded-sm border border-border bg-card transition-colors duration-300 hover:border-foreground/40"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden border-b border-border bg-studio">
                    <Image
                      src={category.imageUrl}
                      alt={category.imageAlt}
                      fill
                      sizes="(max-width: 640px) 50vw, 25vw"
                      className="object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-serif text-lg font-normal text-foreground">
                      {category.title}
                    </h3>
                    <div
                      aria-hidden="true"
                      className="mt-1.5 h-px w-6 origin-left scale-x-50 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100 motion-reduce:transition-none"
                    />
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {category.subtitle}
                    </p>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </SectionErrorBoundary>
      </section>

      {/* Ready to Ship Featured Watch Grid */}
      <section className="border-y border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <SectionErrorBoundary sectionTitle="Ready to Ship">
            <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                  In Stock in Bengaluru
                </p>
                <h2 className="mt-2 font-serif text-2xl font-normal text-foreground sm:text-3xl">
                  Ready to Ship
                </h2>
              </div>
              <Link
                href="/watches?sort=featured"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                View Full Catalog
              </Link>
            </div>

            {featuredWatches.length === 0 ? (
              <p className="mt-8 text-sm text-muted-foreground">
                Featured inventory is currently updating. Explore the full catalog instead.
              </p>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
                {featuredWatches.map((watch, index) => (
                  <Reveal key={watch.id} delayMs={(index % 4) * 65} className="h-full">
                    <WatchCard watch={watch} priority={index < 4} />
                  </Reveal>
                ))}
              </div>
            )}
          </SectionErrorBoundary>
        </div>
      </section>

      {/* The Watch Guide Editorial Section */}
      <section id="watch-guide" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionErrorBoundary sectionTitle="The Watch Guide">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <Reveal className="lg:col-span-5">
              <div className="group relative aspect-[3/2] w-full overflow-hidden rounded-sm border border-border bg-[#111111]">
                <Image
                  src="/images/guide-movement.jpg"
                  alt="Macro photograph of a mechanical watch caliber with Geneva stripes and blued screws"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Mechanical escapement, rhodium bridges, and heat-blued fasteners.
              </p>
            </Reveal>

            <div className="lg:col-span-7">
              <Reveal>
                <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                  Reference Reading
                </p>
                <h2 className="mt-2 font-serif text-2xl font-normal text-foreground sm:text-3xl">
                  The Watch Guide
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  Practical notes on caliber engineering, wrist proportions, and long-term care
                  written for informed ownership.
                </p>
              </Reveal>

              <div className="mt-6 divide-y divide-border border-y border-border">
                {WATCH_GUIDE_ARTICLES.map((article, idx) => (
                  <Reveal key={article.slug} delayMs={idx * 75}>
                    <article className="group border-l-2 border-transparent py-5 pl-0 transition-[border-color,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-accent hover:pl-3 motion-reduce:transition-none">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="font-semibold tracking-[0.14em] text-accent-text uppercase">
                          {article.kicker}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span className="tabular-nums">{article.readMinutes} min read</span>
                      </div>
                      <h3 className="mt-1.5 font-serif text-lg font-normal text-foreground">
                        <Link
                          href={`/watch-guide#${article.slug}`}
                          className="hover:underline hover:decoration-accent hover:underline-offset-4"
                        >
                          {article.title}
                        </Link>
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {article.summary}
                      </p>
                    </article>
                  </Reveal>
                ))}
              </div>

              <Link
                href="/watch-guide"
                className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.12em] text-foreground uppercase hover:underline hover:decoration-accent hover:underline-offset-4"
              >
                Read All Guides
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </SectionErrorBoundary>
      </section>

      {/* Authenticity & Warranty Trust Bar */}
      <section
        aria-label="Authenticity and service assurances"
        className="border-t border-border bg-card"
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST_ITEMS.map(({ icon: Icon, title, body }, idx) => (
              <Reveal key={title} delayMs={idx * 65}>
                <div className="flex gap-3.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-border bg-background text-foreground">
                    <Icon
                      className="h-4 w-4 text-accent-text"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <h2 className="font-sans text-xs font-semibold tracking-[0.06em] text-foreground uppercase">
                      {title}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{body}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
