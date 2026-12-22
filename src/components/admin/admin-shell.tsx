"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  ShieldCheck,
  Store,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { SignOutButton } from "@/components/store/sign-out-button";

const ADMIN_NAV = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard, exact: true },
  { label: "Catalog & Prices", href: "/admin/catalog", icon: Package, exact: false },
  { label: "Inventory Tracker", href: "/admin/inventory", icon: Boxes, exact: false },
  { label: "Orders & Payments", href: "/admin/orders", icon: ReceiptText, exact: false },
  { label: "Customers", href: "/admin/customers", icon: Users, exact: false },
] as const;

export function AdminShell({
  adminName,
  adminEmail,
  children,
}: {
  adminName: string;
  adminEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  function isActive(href: string, exact: boolean): boolean {
    if (exact) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="border-b border-border px-5 py-5">
          <p className="text-[10px] font-medium tracking-[0.18em] text-accent-text uppercase">
            Operations Portal
          </p>
          <p className="mt-1 font-serif text-lg tracking-[0.06em] text-foreground uppercase">
            Horology House
          </p>
        </div>

        <nav aria-label="Admin navigation" className="p-3">
          <ul className="space-y-1">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href, item.exact);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-2.5 rounded-sm px-3 py-2.5 text-xs font-medium tracking-[0.06em] transition-colors ${
                      active
                        ? "border-l-2 border-accent bg-background text-foreground"
                        : "text-muted-foreground hover:bg-background hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="mt-6 border-t border-border pt-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <Store className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
              View Storefront
            </Link>
          </div>
        </nav>
      </div>

      <div className="border-t border-border p-4">
        <div className="flex items-center gap-2 text-[10px] font-medium tracking-[0.12em] text-accent-text uppercase">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          MFA Verified
        </div>
        <p className="mt-2 truncate text-xs font-medium text-foreground">{adminName}</p>
        <p className="truncate text-[11px] text-muted-foreground">{adminEmail}</p>
        <div className="mt-3">
          <SignOutButton />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile Top Bar */}
      <div className="flex h-14 items-center justify-between border-b border-border bg-card px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open admin menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-foreground hover:bg-muted"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="font-serif text-sm tracking-[0.12em] text-foreground uppercase">
          Admin Portal
        </span>
        <span className="w-9" aria-hidden="true" />
      </div>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#111111]/45"
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation drawer"
            className="relative z-10 flex h-full w-64 flex-col border-r border-border bg-card"
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close admin menu"
              className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-sm text-foreground hover:bg-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            {navContent}
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10">{children}</div>
    </div>
  );
}
