"use client";

import Link from "next/link";
import { Menu, ShoppingBag, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useCart } from "@/components/store/cart-provider";
import { SearchPopover } from "@/components/store/search-popover";

const NAV_LINKS = [
  { label: "Brands", href: "/brands" },
  { label: "Men", href: "/watches?gender=MENS" },
  { label: "Women", href: "/watches?gender=WOMENS" },
  { label: "Collections", href: "/watches" },
  { label: "Watch Guide", href: "/watch-guide" },
  { label: "Track Order", href: "/track-order" },
] as const;

export function SiteHeader({ initialUserName }: { initialUserName: string | null }) {
  const { cart, openCart } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-foreground hover:bg-muted lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
            </button>

            <Link
              href="/"
              className="shrink-0 font-serif text-base tracking-[0.14em] text-foreground uppercase sm:text-lg"
            >
              Horology House
            </Link>
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="hh-nav-link text-[11px] font-medium tracking-[0.12em] whitespace-nowrap text-muted-foreground uppercase transition-colors hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <div className="hidden md:block">
              <SearchPopover variant="desktop" />
            </div>

            <Link
              href={initialUserName ? "/account/orders" : "/account/sign-in"}
              aria-label={initialUserName ? `${initialUserName} account` : "Account sign in"}
              className="inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-foreground transition-colors hover:bg-muted"
            >
              <User className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              <span className="hidden text-[11px] font-medium tracking-[0.08em] uppercase xl:inline">
                {initialUserName ? initialUserName.split(" ")[0] : "Account"}
              </span>
            </Link>

            <button
              type="button"
              onClick={openCart}
              aria-label={`${cart.itemCount} ${cart.itemCount === 1 ? "item" : "items"} — open shopping bag`}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-foreground transition-colors hover:bg-muted"
            >
              <ShoppingBag className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              <span
                key={cart.itemCount}
                className={`min-w-[1.25rem] rounded-sm bg-foreground px-1 py-0.5 text-center text-[10px] leading-none font-medium text-background tabular-nums ${
                  cart.itemCount > 0 ? "hh-tick-pulse" : ""
                }`}
              >
                {cart.itemCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div
            className="hh-backdrop-in fixed inset-0 bg-[#111111]/45"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="hh-slide-in-left relative z-10 flex h-full w-full max-w-xs flex-col border-r border-border bg-card"
          >
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <span className="font-serif text-base tracking-[0.14em] text-foreground uppercase">
                Horology House
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="border-b border-border p-4">
              <SearchPopover variant="mobile" onNavigate={() => setMobileMenuOpen(false)} />
            </div>

            <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-4 py-4">
              <ul className="divide-y divide-border">
                {NAV_LINKS.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block py-3.5 text-xs font-medium tracking-[0.14em] text-foreground uppercase"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href={initialUserName ? "/account/orders" : "/account/sign-in"}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block py-3.5 text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase"
                  >
                    {initialUserName ? `Orders (${initialUserName})` : "Sign In"}
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
