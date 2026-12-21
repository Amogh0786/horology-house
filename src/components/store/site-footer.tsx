import Link from "next/link";
import { BRAND_DIRECTORY } from "@/lib/catalog";
import { getStorePublicConfig } from "@/lib/store-config";

export function SiteFooter() {
  const store = getStorePublicConfig();

  return (
    <footer className="no-print border-t border-border bg-card">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-serif text-lg tracking-[0.1em] text-foreground uppercase">
              {store.storeName}
            </p>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted-foreground">
              Independent watch retailer offering factory-sealed Swiss and Japanese timepieces with
              stamped manufacturer warranties and insured dispatch across India.
            </p>
            <p className="mt-4 text-xs text-muted-foreground">{store.shortAddress}</p>
          </div>

          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Collections
            </h2>
            <ul className="mt-4 space-y-2.5 text-xs text-muted-foreground">
              <li>
                <Link href="/watches" className="hover:text-foreground">
                  All Timepieces
                </Link>
              </li>
              <li>
                <Link href="/watches?gender=MENS" className="hover:text-foreground">
                  Men&apos;s Watches
                </Link>
              </li>
              <li>
                <Link href="/watches?gender=WOMENS" className="hover:text-foreground">
                  Women&apos;s Watches
                </Link>
              </li>
              <li>
                <Link href="/watches?category=dive" className="hover:text-foreground">
                  Dive Watches
                </Link>
              </li>
              <li>
                <Link href="/watches?category=chronograph" className="hover:text-foreground">
                  Chronographs
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Brands
            </h2>
            <ul className="mt-4 space-y-2.5 text-xs text-muted-foreground">
              {BRAND_DIRECTORY.map((brand) => (
                <li key={brand.name}>
                  <Link
                    href={`/watches?brand=${encodeURIComponent(brand.name)}`}
                    className="hover:text-foreground"
                  >
                    {brand.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Client Services
            </h2>
            <ul className="mt-4 space-y-2.5 text-xs text-muted-foreground">
              <li>
                <Link href="/watch-guide" className="hover:text-foreground">
                  The Watch Guide
                </Link>
              </li>
              <li>
                <Link href="/track-order" className="hover:text-foreground">
                  Track Order
                </Link>
              </li>
              <li>
                <Link href="/account/orders" className="hover:text-foreground">
                  Order History &amp; Invoices
                </Link>
              </li>
              <li>
                <Link href="/checkout" className="hover:text-foreground">
                  Checkout Information
                </Link>
              </li>
              {store.conciergeEmail && (
                <li>
                  <a
                    href={`mailto:${store.conciergeEmail}`}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    Concierge: {store.conciergeEmail}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {store.storeName}. All prices inclusive of GST.
          </p>
          <p>Insured courier dispatch &middot; Stamped manufacturer warranty</p>
        </div>
      </div>
    </footer>
  );
}
