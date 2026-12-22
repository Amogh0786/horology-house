"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { formatShortInrFromPaise } from "@/lib/catalog";

interface SearchWatchItem {
  id: string;
  slug: string;
  brand: string;
  name: string;
  referenceNumber: string;
  sellingPricePaise: number;
  thumbnailUrl: string;
  thumbnailAlt: string;
}

interface SearchBrandItem {
  name: string;
  count: number;
}

interface SearchResponse {
  watches: SearchWatchItem[];
  brands: SearchBrandItem[];
}

interface SearchPopoverProps {
  onNavigate?: () => void;
  variant?: "desktop" | "mobile";
}

export function SearchPopover({ onNavigate, variant = "desktop" }: SearchPopoverProps) {
  const router = useRouter();
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [isExpanded, setIsExpanded] = useState(variant === "mobile");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse>({ watches: [], brands: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [errorText, setErrorText] = useState<string | null>(null);

  const flatTargets = [
    ...results.brands.map((brand) => ({
      href: `/watches?brand=${encodeURIComponent(brand.name)}`,
      label: brand.name,
    })),
    ...results.watches.map((watch) => ({
      href: `/watches/${watch.slug}`,
      label: `${watch.brand} ${watch.name}`,
    })),
  ];

  // Debounced (300ms) live search with AbortController to avoid race conditions.
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setErrorText(null);
      try {
        const res = await fetch(`/api/watches/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Search request failed");
        }
        const data = (await res.json()) as SearchResponse;
        setResults(data);
        setActiveIndex(-1);
        setIsOpen(true);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setErrorText("Unable to load search suggestions.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Close popover on outside click.
  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        if (variant === "desktop" && query.trim() === "") {
          setIsExpanded(false);
        }
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [query, variant]);

  function closeAll() {
    setIsOpen(false);
    setActiveIndex(-1);
    if (variant === "desktop") {
      setIsExpanded(false);
    }
  }

  function handleSelectHref(href: string) {
    closeAll();
    setQuery("");
    onNavigate?.();
    router.push(href);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAll();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (flatTargets.length > 0) {
        setIsOpen(true);
        setActiveIndex((prev) => (prev + 1) % flatTargets.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (flatTargets.length > 0) {
        setIsOpen(true);
        setActiveIndex((prev) => (prev <= 0 ? flatTargets.length - 1 : prev - 1));
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const target = activeIndex >= 0 ? flatTargets[activeIndex] : undefined;
      if (target) {
        handleSelectHref(target.href);
      } else if (query.trim()) {
        handleSelectHref(`/watches?q=${encodeURIComponent(query.trim())}`);
      }
    }
  }

  if (variant === "desktop" && !isExpanded) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsExpanded(true);
          window.requestAnimationFrame(() => inputRef.current?.focus());
        }}
        aria-label="Search watches and brands"
        className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Search className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
      </button>
    );
  }

  const hasQuery = query.trim().length > 0;
  const hasResults = results.brands.length > 0 || results.watches.length > 0;

  return (
    <div ref={containerRef} className={variant === "mobile" ? "relative w-full" : "relative w-64"}>
      <label htmlFor={`${listboxId}-input`} className="sr-only">
        Search watches, brands, or reference numbers
      </label>
      <div className="flex h-9 items-center rounded-sm border border-border bg-card px-2.5 focus-within:border-foreground">
        <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          id={`${listboxId}-input`}
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label="Search watches, brands, or reference numbers"
          aria-expanded={isOpen && hasQuery}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
          value={query}
          onChange={(e) => {
            const nextVal = e.target.value;
            setQuery(nextVal);
            if (nextVal.trim()) {
              setIsOpen(true);
            } else {
              setResults({ watches: [], brands: [] });
              setIsLoading(false);
              setErrorText(null);
              setActiveIndex(-1);
              setIsOpen(false);
            }
          }}
          onFocus={() => {
            if (hasQuery) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search ref., brand, model"
          className="w-full min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        {(hasQuery || variant === "desktop") && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults({ watches: [], brands: [] });
              closeAll();
            }}
            aria-label="Clear and close search"
            className="ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {isOpen && hasQuery && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className={
            variant === "mobile"
              ? "hh-popover-in absolute right-0 left-0 z-50 mt-1.5 max-h-[60vh] overflow-y-auto rounded-sm border border-border bg-card"
              : "hh-popover-in absolute right-0 z-50 mt-1.5 max-h-[70vh] w-[28rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-sm border border-border bg-card"
          }
        >
          {isLoading ? (
            <div className="space-y-2.5 p-3">
              <div className="h-12 animate-pulse rounded-sm bg-muted" />
              <div className="h-12 animate-pulse rounded-sm bg-muted" />
            </div>
          ) : errorText ? (
            <p className="px-4 py-3 text-xs text-muted-foreground">{errorText}</p>
          ) : !hasResults ? (
            <div className="px-4 py-5 text-center">
              <p className="text-xs text-foreground">No matches for &ldquo;{query.trim()}&rdquo;</p>
              <Link
                href="/watches"
                onClick={() => {
                  closeAll();
                  onNavigate?.();
                }}
                className="mt-2 inline-block text-xs text-accent-text underline underline-offset-4"
              >
                Browse full collection
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {results.brands.length > 0 && (
                <div className="p-2">
                  <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    Brands
                  </p>
                  {results.brands.map((brand, idx) => {
                    const selected = activeIndex === idx;
                    return (
                      <Link
                        key={brand.name}
                        id={`${listboxId}-opt-${idx}`}
                        role="option"
                        aria-selected={selected}
                        href={`/watches?brand=${encodeURIComponent(brand.name)}`}
                        onClick={() => {
                          closeAll();
                          setQuery("");
                          onNavigate?.();
                        }}
                        className={`flex items-center justify-between rounded-sm px-2 py-2 text-xs transition-colors ${
                          selected ? "bg-muted text-foreground" : "text-foreground hover:bg-muted"
                        }`}
                      >
                        <span className="font-medium">{brand.name}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {brand.count} {brand.count === 1 ? "watch" : "watches"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}

              {results.watches.length > 0 && (
                <div className="p-2">
                  <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    Timepieces
                  </p>
                  {results.watches.map((watch, idx) => {
                    const flatIdx = results.brands.length + idx;
                    const selected = activeIndex === flatIdx;
                    return (
                      <Link
                        key={watch.id}
                        id={`${listboxId}-opt-${flatIdx}`}
                        role="option"
                        aria-selected={selected}
                        href={`/watches/${watch.slug}`}
                        onClick={() => {
                          closeAll();
                          setQuery("");
                          onNavigate?.();
                        }}
                        className={`flex items-center gap-3 rounded-sm px-2 py-2 transition-colors ${
                          selected ? "bg-muted" : "hover:bg-muted"
                        }`}
                      >
                        <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-sm border border-border bg-studio">
                          <Image
                            src={watch.thumbnailUrl}
                            alt={watch.thumbnailAlt}
                            fill
                            sizes="44px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                            {watch.brand}
                          </p>
                          <p className="font-serif text-sm leading-snug text-foreground">
                            {watch.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            Ref. {watch.referenceNumber}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-medium text-foreground tabular-nums">
                          {formatShortInrFromPaise(watch.sellingPricePaise)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}

              <div className="p-2">
                <Link
                  href={`/watches?q=${encodeURIComponent(query.trim())}`}
                  onClick={() => {
                    closeAll();
                    setQuery("");
                    onNavigate?.();
                  }}
                  className="block rounded-sm px-2 py-2 text-center text-[11px] font-medium tracking-[0.12em] text-foreground uppercase hover:bg-muted"
                >
                  View all results for &ldquo;{query.trim()}&rdquo;
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
