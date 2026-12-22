"use client";

import Image from "next/image";
import Link from "next/link";
import { Loader2, Minus, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useCart } from "@/components/store/cart-provider";
import { formatShortInrFromPaise } from "@/lib/catalog";

export function CartDrawer() {
  const {
    cart,
    isOpen,
    isInitialLoading,
    mutatingItemId,
    error,
    closeCart,
    clearError,
    updateQuantity,
    removeItem,
  } = useCart();

  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousActive = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeCart();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previousActive?.focus?.();
    };
  }, [isOpen, closeCart]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
      <div
        className="hh-backdrop-in fixed inset-0 bg-foreground/40"
        aria-hidden="true"
        onClick={closeCart}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        className="hh-slide-in-right relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 id="cart-drawer-title" className="font-serif text-xl font-normal text-foreground">
              Shopping Bag
            </h2>
            <p className="text-xs text-muted-foreground tabular-nums">
              {cart.itemCount} {cart.itemCount === 1 ? "timepiece" : "timepieces"} &middot;
              Server-verified pricing
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeCart}
            aria-label="Close shopping bag"
            className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 border-b border-border bg-muted px-5 py-3 text-xs text-foreground"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {cart.warnings.length > 0 && (
          <div className="border-b border-accent/40 bg-muted px-5 py-3 text-xs text-foreground">
            {cart.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {isInitialLoading ? (
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-sm bg-muted" />
              <div className="h-24 animate-pulse rounded-sm bg-muted" />
            </div>
          ) : cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <p className="font-serif text-xl text-foreground">Your bag is empty</p>
              <p className="mt-2 max-w-xs text-xs leading-relaxed text-muted-foreground">
                Explore factory-sealed mechanical, Spring Drive, and quartz watches ready for
                insured dispatch.
              </p>
              <Link
                href="/watches"
                onClick={closeCart}
                className={buttonVariants({ variant: "outline", size: "sm", className: "mt-6" })}
              >
                Explore Collection
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {cart.items.map((item) => {
                const isBusy = mutatingItemId === item.id;
                return (
                  <li key={item.id} className="flex gap-4 py-4 first:pt-0">
                    <Link
                      href={`/watches/${item.slug}`}
                      onClick={closeCart}
                      className="relative h-24 w-20 shrink-0 overflow-hidden rounded-sm border border-border bg-studio"
                    >
                      <Image
                        src={item.thumbnailUrl}
                        alt={item.thumbnailAlt}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                            {item.brand}
                          </p>
                          <Link
                            href={`/watches/${item.slug}`}
                            onClick={closeCart}
                            className="block truncate font-serif text-sm text-foreground hover:underline"
                          >
                            {item.name}
                          </Link>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            Ref. {item.referenceNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void removeItem(item.id)}
                          aria-label={`Remove ${item.brand} ${item.name}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <div className="mt-auto flex items-center justify-between pt-3">
                        <div className="inline-flex items-center rounded-sm border border-border">
                          <button
                            type="button"
                            disabled={isBusy || item.quantity <= 1}
                            onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                            aria-label={`Decrease quantity for ${item.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center text-foreground hover:bg-muted disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="min-w-[2rem] text-center text-xs font-medium text-foreground tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy || item.quantity >= item.maxAllowedQty}
                            onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                            aria-label={`Increase quantity for ${item.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center text-foreground hover:bg-muted disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>

                        <span className="text-sm font-medium text-foreground tabular-nums">
                          {formatShortInrFromPaise(item.lineTotalPaise)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="border-t border-border bg-background px-5 py-4">
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between text-foreground">
                <dt>Subtotal (incl. GST)</dt>
                <dd className="font-medium tabular-nums">
                  {formatShortInrFromPaise(cart.subtotalPaise)}
                </dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>GST component (18%)</dt>
                <dd className="tabular-nums">{formatShortInrFromPaise(cart.taxIncludedPaise)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Insured Courier Delivery</dt>
                <dd>Complimentary</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-2.5 text-sm font-medium text-foreground">
                <dt>Estimated Total</dt>
                <dd className="tabular-nums">{formatShortInrFromPaise(cart.totalPaise)}</dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/checkout"
                onClick={closeCart}
                className={buttonVariants({ size: "lg", className: "w-full" })}
              >
                Proceed to Checkout
              </Link>
              <Button variant="ghost" size="sm" onClick={closeCart} className="w-full">
                Continue Browsing
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
