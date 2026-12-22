import Image from "next/image";
import Link from "next/link";
import { MOVEMENT_LABELS, formatShortInrFromPaise } from "@/lib/catalog";
import type { WatchCardDto } from "@/services/watch.service";

interface WatchCardProps {
  watch: WatchCardDto;
  priority?: boolean;
}

export function WatchCard({ watch, priority = false }: WatchCardProps) {
  const hasSavings = watch.mrpPaise > watch.sellingPricePaise;
  const stockLabel =
    watch.stockStatus === "OUT_OF_STOCK"
      ? "Out of stock"
      : watch.stockStatus === "LOW_STOCK"
        ? `Only ${watch.stockQty} left`
        : "Ready to ship";

  return (
    <article className="group flex h-full flex-col rounded-sm border border-border bg-card transition-colors duration-300 hover:border-foreground/40">
      <Link
        href={`/watches/${watch.slug}`}
        className="relative block aspect-[4/5] w-full overflow-hidden border-b border-border bg-studio focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <Image
          src={watch.primaryImage.url}
          alt={watch.primaryImage.altText}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          priority={priority}
          className="object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none"
        />
        {watch.stockStatus === "LOW_STOCK" && (
          <span className="absolute top-2.5 left-2.5 rounded-sm border border-border bg-card px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] text-foreground uppercase tabular-nums">
            {stockLabel}
          </span>
        )}
        {watch.stockStatus === "OUT_OF_STOCK" && (
          <span className="absolute top-2.5 left-2.5 rounded-sm border border-border bg-card px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
            Sold out
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          {watch.brand}
        </p>
        <h3 className="mt-1 font-serif text-base leading-snug font-normal text-foreground">
          <Link
            href={`/watches/${watch.slug}`}
            className="hover:underline hover:decoration-accent hover:underline-offset-4 focus-visible:outline-none"
          >
            {watch.name}
          </Link>
        </h3>
        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
          Ref. {watch.referenceNumber}
        </p>
        <p className="mt-1 text-xs text-muted-foreground tabular-nums">
          {watch.caseSizeMm.toFixed(1).replace(/\.0$/, "")} mm &middot;{" "}
          {MOVEMENT_LABELS[watch.movement]}
        </p>

        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-border pt-3">
            <span className="text-sm font-medium text-foreground tabular-nums">
              {formatShortInrFromPaise(watch.sellingPricePaise)}
            </span>
            {hasSavings && (
              <span className="text-xs text-muted-foreground tabular-nums line-through">
                {formatShortInrFromPaise(watch.mrpPaise)}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>{stockLabel} &middot; Incl. GST</span>
            <span
              aria-hidden="true"
              className="translate-x-0 text-accent-text opacity-0 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:opacity-100 motion-reduce:transition-none"
            >
              &rarr;
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
