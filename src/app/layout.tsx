import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { CartDrawer } from "@/components/store/cart-drawer";
import { CartProvider } from "@/components/store/cart-provider";
import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { getCurrentUser } from "@/services/auth.service";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Horology House — Fine Mechanical & Quartz Timepieces",
    template: "%s | Horology House",
  },
  description:
    "Factory-sealed Swiss and Japanese luxury watches with stamped manufacturer warranties and insured dispatch across India.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${playfairDisplay.variable}`}
    >
      <body className="flex min-h-screen flex-col">
        <a
          href="#main-content"
          className="no-print sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-sm focus:bg-foreground focus:px-4 focus:py-2 focus:text-xs focus:text-background"
        >
          Skip to main content
        </a>
        <CartProvider>
          <SiteHeader initialUserName={user?.name ?? null} />
          <div id="main-content" className="flex-1">
            {children}
          </div>
          <SiteFooter />
          <CartDrawer />
        </CartProvider>
      </body>
    </html>
  );
}
