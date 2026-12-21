"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { WatchCard } from "@/components/store/watch-card";
import { Button } from "@/components/ui/button";
import {
  CASE_SIZE_BUCKETS,
  GENDER_LABELS,
  MOVEMENT_LABELS,
  PRICE_RANGE_PRESETS,
  SORT_OPTIONS,
  STRAP_LABELS,
  WATCH_CATEGORIES,
  type CaseSizeBucket,
  type MovementTypeKey,
  type StrapMaterialKey,
  type WatchCategorySlug,
  type WatchGenderKey,
  type WatchSortKey,
} from "@/lib/catalog";
import type { WatchFacetsDto, WatchListResultDto } from "@/services/watch.service";

interface CatalogBrowserProps {
  initialData: WatchListResultDto;
  facets: WatchFacetsDto;
}

function splitCsv(raw: string | null): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function CatalogSkeletonGrid() {
  return (
    <div
      aria-label="Loading timepieces"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="overflow-hidden rounded-sm border border-border bg-card">
          <div className="aspect-[4/5] animate-pulse bg-muted" />
          <div className="space-y-2.5 p-4">
            <div className="h-3 w-16 animate-pulse rounded-sm bg-muted" />
            <div className="h-5 w-3/4 animate-pulse rounded-sm bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded-sm bg-muted" />
            <div className="mt-4 h-4 w-24 animate-pulse rounded-sm bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CatalogBrowser({ initialData, facets }: CatalogBrowserProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<WatchListResultDto>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const isFirstRender = useRef(true);
  const lastFetchedQuery = useRef(searchParams.toString());
  const closeDrawerRef = useRef<HTMLButtonElement>(null);

  const selectedBrands = useMemo(() => splitCsv(searchParams.get("brand")), [searchParams]);
  const selectedMovements = useMemo(
    () => splitCsv(searchParams.get("movement")) as MovementTypeKey[],
    [searchParams],
  );
  const selectedStraps = useMemo(
    () => splitCsv(searchParams.get("strap")) as StrapMaterialKey[],
    [searchParams],
  );
  const selectedGenders = useMemo(
    () => splitCsv(searchParams.get("gender")) as WatchGenderKey[],
    [searchParams],
  );
  const selectedCaseSize = (searchParams.get("caseSize") ?? "") as CaseSizeBucket | "";
  const selectedCategory = (searchParams.get("category") ?? "") as WatchCategorySlug | "";
  const selectedPriceMin = searchParams.get("priceMin") ?? "";
  const selectedPriceMax = searchParams.get("priceMax") ?? "";
  const selectedSort = (searchParams.get("sort") ?? "featured") as WatchSortKey;
  const searchTerm = searchParams.get("q") ?? "";
  const currentPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const queryString = searchParams.toString();

  // Fetch filtered catalog from server whenever URL query params change.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (queryString === lastFetchedQuery.current) {
      return;
    }

    const controller = new AbortController();
    const load = async () => {
      setIsLoading(true);
      setFetchError(null);
      try {
        const res = await fetch(`/api/watches?${queryString}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Failed to load watches");
        }
        const json = (await res.json()) as WatchListResultDto;
        setData(json);
        lastFetchedQuery.current = queryString;
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setFetchError("Unable to update filtered results. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void load();
    return () => controller.abort();
  }, [queryString]);

  useEffect(() => {
    if (!mobileFilterOpen) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeDrawerRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileFilterOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileFilterOpen]);

  const updateParams = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const next = new URLSearchParams(searchParams.toString());
      mutate(next);
      // Reset page whenever filters or sort change (unless page itself was changed).
      const str = next.toString();
      router.replace(str ? `/watches?${str}` : "/watches", { scroll: false });
    },
    [router, searchParams],
  );

  const toggleMultiValue = (key: string, value: string) => {
    updateParams((params) => {
      const current = splitCsv(params.get(key));
      const exists = current.includes(value);
      const updated = exists ? current.filter((v) => v !== value) : [...current, value];
      if (updated.length > 0) {
        params.set(key, updated.join(","));
      } else {
        params.delete(key);
      }
      params.delete("page");
    });
  };

  const setSingleValue = (key: string, value: string | undefined) => {
    updateParams((params) => {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      params.delete("page");
    });
  };

  const setPriceRange = (minPaise?: number, maxPaise?: number) => {
    updateParams((params) => {
      if (minPaise !== undefined) {
        params.set("priceMin", String(minPaise));
      } else {
        params.delete("priceMin");
      }
      if (maxPaise !== undefined) {
        params.set("priceMax", String(maxPaise));
      } else {
        params.delete("priceMax");
      }
      params.delete("page");
    });
  };

  const clearAllFilters = () => {
    router.replace("/watches", { scroll: false });
  };

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (searchTerm) {
    activeChips.push({
      key: `q-${searchTerm}`,
      label: `Search: ${searchTerm}`,
      onRemove: () => setSingleValue("q", undefined),
    });
  }
  if (selectedCategory) {
    const cat = WATCH_CATEGORIES.find((c) => c.slug === selectedCategory);
    activeChips.push({
      key: `cat-${selectedCategory}`,
      label: `Category: ${cat?.title ?? selectedCategory}`,
      onRemove: () => setSingleValue("category", undefined),
    });
  }
  for (const brand of selectedBrands) {
    activeChips.push({
      key: `brand-${brand}`,
      label: brand,
      onRemove: () => toggleMultiValue("brand", brand),
    });
  }
  for (const movement of selectedMovements) {
    activeChips.push({
      key: `mov-${movement}`,
      label: MOVEMENT_LABELS[movement] ?? movement,
      onRemove: () => toggleMultiValue("movement", movement),
    });
  }
  for (const strap of selectedStraps) {
    activeChips.push({
      key: `strap-${strap}`,
      label: STRAP_LABELS[strap] ?? strap,
      onRemove: () => toggleMultiValue("strap", strap),
    });
  }
  for (const gender of selectedGenders) {
    activeChips.push({
      key: `gen-${gender}`,
      label: GENDER_LABELS[gender] ?? gender,
      onRemove: () => toggleMultiValue("gender", gender),
    });
  }
  if (selectedCaseSize) {
    const bucket = CASE_SIZE_BUCKETS.find((b) => b.value === selectedCaseSize);
    activeChips.push({
      key: `size-${selectedCaseSize}`,
      label: bucket?.label ?? selectedCaseSize,
      onRemove: () => setSingleValue("caseSize", undefined),
    });
  }
  if (selectedPriceMin || selectedPriceMax) {
    const matched = PRICE_RANGE_PRESETS.find(
      (p) =>
        (p.minPaise !== undefined ? String(p.minPaise) : "") === selectedPriceMin &&
        (p.maxPaise !== undefined ? String(p.maxPaise) : "") === selectedPriceMax,
    );
    activeChips.push({
      key: "price",
      label: matched?.label ?? "Custom price range",
      onRemove: () => setPriceRange(undefined, undefined),
    });
  }

  const filterFormContent = (
    <div className="space-y-6">
      {/* Category */}
      <fieldset>
        <legend className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Category
        </legend>
        <div className="mt-3 space-y-2">
          {WATCH_CATEGORIES.map((category) => {
            const active = selectedCategory === category.slug;
            return (
              <label
                key={category.slug}
                className="flex cursor-pointer items-center gap-2.5 text-xs"
              >
                <input
                  type="radio"
                  name="category-filter"
                  checked={active}
                  onChange={() => setSingleValue("category", active ? undefined : category.slug)}
                  onClick={() => {
                    if (active) {
                      setSingleValue("category", undefined);
                    }
                  }}
                  className="h-3.5 w-3.5 accent-[#111111]"
                />
                <span className={active ? "font-medium text-foreground" : "text-muted-foreground"}>
                  {category.title}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Brand */}
      <fieldset className="border-t border-border pt-5">
        <legend className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Brand
        </legend>
        <div className="mt-3 space-y-2">
          {facets.brands.map((brand) => {
            const checked = selectedBrands.includes(brand.value);
            return (
              <label
                key={brand.value}
                className="flex cursor-pointer items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMultiValue("brand", brand.value)}
                    className="h-3.5 w-3.5 rounded-sm accent-[#111111]"
                  />
                  <span
                    className={checked ? "font-medium text-foreground" : "text-muted-foreground"}
                  >
                    {brand.value}
                  </span>
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {brand.count}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Gender */}
      <fieldset className="border-t border-border pt-5">
        <legend className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Gender
        </legend>
        <div className="mt-3 space-y-2">
          {facets.genders.map((g) => {
            const checked = selectedGenders.includes(g.value);
            return (
              <label
                key={g.value}
                className="flex cursor-pointer items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMultiValue("gender", g.value)}
                    className="h-3.5 w-3.5 rounded-sm accent-[#111111]"
                  />
                  <span
                    className={checked ? "font-medium text-foreground" : "text-muted-foreground"}
                  >
                    {GENDER_LABELS[g.value]}
                  </span>
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{g.count}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Movement */}
      <fieldset className="border-t border-border pt-5">
        <legend className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Movement
        </legend>
        <div className="mt-3 space-y-2">
          {facets.movements.map((m) => {
            const checked = selectedMovements.includes(m.value);
            return (
              <label
                key={m.value}
                className="flex cursor-pointer items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMultiValue("movement", m.value)}
                    className="h-3.5 w-3.5 rounded-sm accent-[#111111]"
                  />
                  <span
                    className={checked ? "font-medium text-foreground" : "text-muted-foreground"}
                  >
                    {MOVEMENT_LABELS[m.value]}
                  </span>
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{m.count}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Case Size */}
      <fieldset className="border-t border-border pt-5">
        <legend className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Case Diameter
        </legend>
        <div className="mt-3 space-y-2">
          {CASE_SIZE_BUCKETS.map((bucket) => {
            const active = selectedCaseSize === bucket.value;
            return (
              <label
                key={bucket.value}
                className="flex cursor-pointer items-center gap-2.5 text-xs"
              >
                <input
                  type="radio"
                  name="case-size-filter"
                  checked={active}
                  onChange={() => setSingleValue("caseSize", bucket.value)}
                  onClick={() => {
                    if (active) {
                      setSingleValue("caseSize", undefined);
                    }
                  }}
                  className="h-3.5 w-3.5 accent-[#111111]"
                />
                <span
                  className={
                    active
                      ? "font-medium text-foreground tabular-nums"
                      : "text-muted-foreground tabular-nums"
                  }
                >
                  {bucket.label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Strap Material */}
      <fieldset className="border-t border-border pt-5">
        <legend className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Strap Material
        </legend>
        <div className="mt-3 space-y-2">
          {facets.straps.map((s) => {
            const checked = selectedStraps.includes(s.value);
            return (
              <label
                key={s.value}
                className="flex cursor-pointer items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMultiValue("strap", s.value)}
                    className="h-3.5 w-3.5 rounded-sm accent-[#111111]"
                  />
                  <span
                    className={checked ? "font-medium text-foreground" : "text-muted-foreground"}
                  >
                    {STRAP_LABELS[s.value]}
                  </span>
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{s.count}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Price Range */}
      <fieldset className="border-t border-border pt-5">
        <legend className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Price Range
        </legend>
        <div className="mt-3 space-y-2">
          {PRICE_RANGE_PRESETS.map((preset) => {
            const minStr = preset.minPaise !== undefined ? String(preset.minPaise) : "";
            const maxStr = preset.maxPaise !== undefined ? String(preset.maxPaise) : "";
            const active = selectedPriceMin === minStr && selectedPriceMax === maxStr;
            return (
              <label key={preset.id} className="flex cursor-pointer items-center gap-2.5 text-xs">
                <input
                  type="radio"
                  name="price-range-filter"
                  checked={active}
                  onChange={() => setPriceRange(preset.minPaise, preset.maxPaise)}
                  onClick={() => {
                    if (active) {
                      setPriceRange(undefined, undefined);
                    }
                  }}
                  className="h-3.5 w-3.5 accent-[#111111]"
                />
                <span
                  className={
                    active
                      ? "font-medium text-foreground tabular-nums"
                      : "text-muted-foreground tabular-nums"
                  }
                >
                  {preset.label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Desktop Sticky Filter Sidebar */}
      <aside aria-label="Catalog filters" className="hidden lg:col-span-3 lg:block">
        <div className="thin-scroll sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-sm border border-border bg-card p-5">
          <div className="mb-5 flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Filters
            </h2>
            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[11px] text-accent-text underline underline-offset-4 hover:text-foreground"
              >
                Clear all
              </button>
            )}
          </div>
          {filterFormContent}
        </div>
      </aside>

      {/* Main Catalog Column */}
      <div className="lg:col-span-9">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded-sm border border-border bg-card px-3.5 text-[11px] font-medium tracking-[0.12em] text-foreground uppercase hover:border-foreground lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
              {activeChips.length > 0 && (
                <span className="rounded-sm bg-foreground px-1.5 py-0.5 text-[10px] leading-none text-background tabular-nums">
                  {activeChips.length}
                </span>
              )}
            </button>
            <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
              Showing {data.items.length} of {data.total}{" "}
              {data.total === 1 ? "timepiece" : "timepieces"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="catalog-sort"
              className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
            >
              Sort
            </label>
            <select
              id="catalog-sort"
              value={selectedSort}
              onChange={(e) => setSingleValue("sort", e.target.value)}
              className="h-9 rounded-sm border border-border bg-card px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="hh-fade-in mt-4 flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2.5 py-1 text-xs text-foreground hover:border-foreground"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                <span className="sr-only">Remove filter</span>
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-2 py-1 text-xs text-accent-text underline underline-offset-4 hover:text-foreground"
            >
              Reset all
            </button>
          </div>
        )}

        {fetchError && (
          <div
            role="alert"
            className="mt-6 rounded-sm border border-border bg-card px-5 py-4 text-xs text-foreground"
          >
            {fetchError}
          </div>
        )}

        <div className="mt-6">
          {isLoading ? (
            <CatalogSkeletonGrid />
          ) : data.items.length === 0 ? (
            <div className="rounded-sm border border-border bg-card px-6 py-16 text-center">
              <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
                No Results
              </p>
              <h2 className="mt-2 font-serif text-2xl font-normal text-foreground">
                No timepieces match these filters
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Try removing one or more filters or widening your price or case diameter range.
              </p>
              <div className="mt-6">
                <Button variant="outline" size="sm" onClick={clearAllFilters}>
                  Clear All Filters
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div
                key={queryString}
                className="hh-fade-in grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3"
              >
                {data.items.map((watch, idx) => (
                  <WatchCard key={watch.id} watch={watch} priority={idx < 3} />
                ))}
              </div>

              {data.totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-10 flex items-center justify-center gap-3 border-t border-border pt-6"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() =>
                      updateParams((params) => {
                        params.set("page", String(currentPage - 1));
                      })
                    }
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Page {currentPage} of {data.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= data.totalPages}
                    onClick={() =>
                      updateParams((params) => {
                        params.set("page", String(currentPage + 1));
                      })
                    }
                  >
                    Next
                  </Button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Bottom-Sheet Filter Drawer */}
      {mobileFilterOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end lg:hidden">
          <div
            className="hh-backdrop-in fixed inset-0 bg-foreground/45"
            aria-hidden="true"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filter-title"
            className="hh-slide-in-up relative z-10 flex max-h-[85vh] w-full flex-col rounded-t-md border-t border-border bg-card"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2
                id="mobile-filter-title"
                className="font-serif text-lg font-normal text-foreground"
              >
                Filter Timepieces
              </h2>
              <button
                ref={closeDrawerRef}
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label="Close filter drawer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{filterFormContent}</div>
            <div className="flex gap-3 border-t border-border bg-background px-5 py-4">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => {
                  clearAllFilters();
                  setMobileFilterOpen(false);
                }}
              >
                Reset
              </Button>
              <Button size="sm" className="flex-1" onClick={() => setMobileFilterOpen(false)}>
                View {data.total} Results
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
