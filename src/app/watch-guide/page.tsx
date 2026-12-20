import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { WATCH_GUIDE_ARTICLES } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "The Watch Guide",
  description:
    "Reference essays on mechanical calibers, Spring Drive regulation, case sizing, and water-resistance care.",
};

export default function WatchGuidePage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <header className="mb-10 border-b border-border pb-6">
        <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Editorial Reference
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal text-foreground sm:text-4xl">
          The Watch Guide
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Factual primers covering movement architecture, proportion, and maintenance for collectors
          and first-time buyers.
        </p>
      </header>

      <div className="relative mb-12 aspect-[16/9] w-full overflow-hidden rounded-sm border border-border bg-[#111111]">
        <Image
          src="/images/guide-movement.jpg"
          alt="Close-up view of a mechanical watch caliber with Geneva stripes and blued screws"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 896px"
          className="object-cover"
        />
      </div>

      <div className="space-y-12">
        {WATCH_GUIDE_ARTICLES.map((article) => (
          <article
            key={article.slug}
            id={article.slug}
            className="scroll-mt-24 rounded-sm border border-border bg-card p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <span className="font-semibold tracking-[0.14em] text-accent-text uppercase">
                {article.kicker}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span className="tabular-nums">{article.readMinutes} min read</span>
            </div>
            <h2 className="mt-2 font-serif text-2xl font-normal text-foreground">
              {article.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{article.summary}</p>

            <div className="mt-6 space-y-5 border-t border-border pt-6">
              {article.sections.map((section) => (
                <div key={section.heading}>
                  <h3 className="font-sans text-xs font-semibold tracking-[0.1em] text-foreground uppercase">
                    {section.heading}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-foreground/85">{section.body}</p>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>

      <div className="mt-12 rounded-sm border border-border bg-background p-6 text-center">
        <p className="font-serif text-xl text-foreground">Ready to compare specifications?</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Filter all 16 references by movement, case diameter, water resistance, and strap.
        </p>
        <Link
          href="/watches"
          className={buttonVariants({ variant: "outline", size: "sm", className: "mt-5" })}
        >
          Explore Collection
        </Link>
      </div>
    </main>
  );
}
