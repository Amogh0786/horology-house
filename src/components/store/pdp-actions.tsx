"use client";

import { ChevronDown, Loader2, Minus, Plus, ShieldCheck, Truck } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/components/store/cart-provider";
import { Button } from "@/components/ui/button";
import { formatShortInrFromPaise } from "@/lib/catalog";

interface PdpActionsProps {
  watchId: string;
  watchTitle: string;
  sellingPricePaise: number;
  stockQty: number;
  stockStatus: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
}

interface ShippingEstimateResponse {
  pincode: string;
  regionLabel: string;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
  estimatedDeliveryDate: string;
  courierName: string;
  codEligible: boolean;
  note: string;
}

const ACCORDION_ITEMS = [
  {
    id: "authenticity",
    title: "Authenticity & Manufacturer Warranty",
    body: "Each watch ships factory-sealed with its original presentation box, serialized guarantee card stamped on the date of dispatch, and full manufacturer-backed international warranty.",
  },
  {
    id: "shipping",
    title: "Insured Dispatch & White-Glove Packaging",
    body: "Orders placed before 2:00 PM IST on business days are inspected and dispatched from our Bengaluru flagship vault via complimentary fully insured courier requiring recipient signature.",
  },
  {
    id: "returns",
    title: "7-Day Unworn Return Policy",
    body: "Unworn timepieces with intact factory stickers, hang tags, links, and complete documentation may be returned within 7 days of delivery for inspection and refund.",
  },
] as const;

export function PdpActions({
  watchId,
  watchTitle,
  sellingPricePaise,
  stockQty,
  stockStatus,
}: PdpActionsProps) {
  const { addToCart, mutatingWatchId, error: cartError } = useCart();
  const maxAllowed = Math.min(stockQty, 5);
  const [quantity, setQuantity] = useState(1);

  const [pincode, setPincode] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<ShippingEstimateResponse | null>(null);

  const [openAccordion, setOpenAccordion] = useState<string | null>("authenticity");

  const isAdding = mutatingWatchId === watchId;
  const isOutOfStock = stockStatus === "OUT_OF_STOCK" || stockQty <= 0;

  const stockDisplay = isOutOfStock
    ? { dot: "bg-muted-foreground", label: "Out of stock — currently unavailable" }
    : stockStatus === "LOW_STOCK"
      ? {
          dot: "bg-accent",
          label: `Low stock — only ${stockQty} ${stockQty === 1 ? "piece" : "pieces"} remaining`,
        }
      : { dot: "bg-foreground", label: `In stock — ${stockQty} pieces ready to ship` };

  async function handleAddToCart() {
    if (isOutOfStock || isAdding) {
      return;
    }
    await addToCart(watchId, quantity);
  }

  async function handlePincodeSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleaned)) {
      setPinError("Enter a valid 6-digit Indian pincode.");
      setEstimate(null);
      return;
    }

    setPinLoading(true);
    setPinError(null);
    try {
      const response = await fetch(
        `/api/shipping/estimate?pincode=${encodeURIComponent(cleaned)}`,
        {
          cache: "no-store",
        },
      );
      if (!response.ok) {
        const json = (await response.json()) as { error?: { message?: string } };
        setPinError(json.error?.message ?? "Unable to check pincode right now.");
        setEstimate(null);
        return;
      }
      const data = (await response.json()) as ShippingEstimateResponse;
      setEstimate(data);
    } catch {
      setPinError("Network error while checking delivery estimate.");
      setEstimate(null);
    } finally {
      setPinLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Real-Time Stock Indicator */}
      <div className="flex items-center gap-2.5 text-xs text-foreground">
        <span className={`h-2 w-2 rounded-full ${stockDisplay.dot}`} aria-hidden="true" />
        <span className="tabular-nums">{stockDisplay.label}</span>
      </div>

      {/* Quantity + Add to Cart */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
        <div
          className="inline-flex h-11 items-center justify-between rounded-sm border border-border bg-card sm:w-32"
          aria-label="Quantity selector"
        >
          <button
            type="button"
            disabled={isOutOfStock || isAdding || quantity <= 1}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="inline-flex h-full w-10 items-center justify-center text-foreground hover:bg-muted disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="text-sm font-medium text-foreground tabular-nums">{quantity}</span>
          <button
            type="button"
            disabled={isOutOfStock || isAdding || quantity >= maxAllowed}
            onClick={() => setQuantity((q) => Math.min(maxAllowed, q + 1))}
            aria-label="Increase quantity"
            className="inline-flex h-full w-10 items-center justify-center text-foreground hover:bg-muted disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <Button
          size="lg"
          disabled={isOutOfStock || isAdding}
          aria-busy={isAdding}
          onClick={() => void handleAddToCart()}
          className="h-11 flex-1"
        >
          {isAdding ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Adding to Bag...
            </>
          ) : isOutOfStock ? (
            "Out of Stock"
          ) : (
            "Add to Bag"
          )}
        </Button>
      </div>

      {cartError && (
        <p
          role="alert"
          className="rounded-sm border border-border bg-muted px-3 py-2 text-xs text-foreground"
        >
          {cartError}
        </p>
      )}

      {/* Delivery Pincode Estimator */}
      <div className="rounded-sm border border-border bg-card p-4">
        <div className="flex items-center gap-2 text-xs font-medium text-foreground">
          <Truck className="h-4 w-4 text-accent-text" strokeWidth={1.6} aria-hidden="true" />
          <span>Delivery Pincode Estimator</span>
        </div>
        <form onSubmit={(e) => void handlePincodeSubmit(e)} className="mt-3 flex gap-2">
          <label htmlFor="delivery-pincode" className="sr-only">
            Enter 6-digit Indian delivery pincode
          </label>
          <input
            id="delivery-pincode"
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
            placeholder="e.g. 560001"
            className="h-9 min-w-0 flex-1 rounded-sm border border-border bg-background px-3 text-xs text-foreground tabular-nums placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
          />
          <Button type="submit" variant="outline" size="sm" disabled={pinLoading}>
            {pinLoading ? "Checking..." : "Check"}
          </Button>
        </form>
        {pinError && (
          <p role="alert" className="mt-2 text-xs text-foreground">
            {pinError}
          </p>
        )}
        {estimate && (
          <div className="hh-fade-up mt-3 space-y-1 border-t border-border pt-3 text-xs">
            <p className="font-medium text-foreground">
              Estimated delivery by {estimate.estimatedDeliveryDate}{" "}
              <span className="font-normal text-muted-foreground tabular-nums">
                ({estimate.estimatedDaysMin}–{estimate.estimatedDaysMax} business days)
              </span>
            </p>
            <p className="text-muted-foreground">
              {estimate.regionLabel} &middot; {estimate.courierName} (Complimentary)
            </p>
            <p className="text-muted-foreground">
              {estimate.codEligible
                ? "COD eligible with OTP verification for qualified orders."
                : "Prepaid insured delivery only for this pincode."}
            </p>
          </div>
        )}
      </div>

      {/* Assurance Strip */}
      <div className="flex items-start gap-2.5 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
        <p>
          Complimentary insured shipping across India. All prices include 18% GST and stamped
          manufacturer warranty.
        </p>
      </div>

      {/* Warranty & Return Accordion */}
      <div className="divide-y divide-border border-y border-border">
        {ACCORDION_ITEMS.map((item) => {
          const isExpanded = openAccordion === item.id;
          return (
            <div key={item.id}>
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={`accordion-panel-${item.id}`}
                onClick={() => setOpenAccordion(isExpanded ? null : item.id)}
                className="flex w-full items-center justify-between gap-4 py-4 text-left text-xs font-medium tracking-[0.06em] text-foreground uppercase hover:text-foreground/80"
              >
                <span>{item.title}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
              <div
                id={`accordion-panel-${item.id}`}
                data-open={isExpanded ? "true" : "false"}
                aria-hidden={!isExpanded}
                className="hh-accordion-panel"
              >
                <div className="hh-accordion-inner">
                  <p className="pb-4 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile Sticky Add to Cart Bar */}
      <div
        data-pdp-sticky-bar="true"
        className="hh-slide-in-up no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              {watchTitle}
            </p>
            <p className="text-sm font-semibold text-foreground tabular-nums">
              {formatShortInrFromPaise(sellingPricePaise)}
            </p>
          </div>
          <Button
            size="sm"
            disabled={isOutOfStock || isAdding}
            aria-busy={isAdding}
            onClick={() => void handleAddToCart()}
            className="h-10 shrink-0 px-5"
          >
            {isAdding ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Adding...
              </>
            ) : isOutOfStock ? (
              "Out of Stock"
            ) : (
              "Add to Bag"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
