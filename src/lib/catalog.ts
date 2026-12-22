export type MovementTypeKey = "AUTOMATIC" | "MANUAL_WIND" | "QUARTZ" | "SOLAR" | "SPRING_DRIVE";

export type StrapMaterialKey =
  "STAINLESS_STEEL" | "LEATHER" | "RUBBER" | "TITANIUM" | "GOLD" | "FABRIC" | "CERAMIC";

export type WatchGenderKey = "MENS" | "WOMENS" | "UNISEX";

export type OrderStatusKey =
  | "PENDING_CONFIRMATION"
  | "CONFIRMED"
  | "PACKED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED";

export type PaymentMethodKey = "ONLINE" | "COD";

export type PaymentStatusKey =
  "UNPAID" | "PENDING" | "PAID" | "FAILED" | "REFUND_INITIATED" | "REFUNDED";

export type StockMovementReasonKey =
  | "ONLINE_ORDER"
  | "COD_ORDER"
  | "ORDER_CANCELLED_RESTOCK"
  | "IN_STORE_SALE"
  | "RESTOCK"
  | "MANUAL_ADJUSTMENT"
  | "INITIAL_CATALOG";

export type WatchCategorySlug = "dress" | "dive" | "chronograph" | "pilot";

export type WatchSortKey = "featured" | "price_asc" | "price_desc" | "newest";

export type CaseSizeBucket = "under-36" | "36-39" | "40-plus";

export const MOVEMENT_LABELS: Record<MovementTypeKey, string> = {
  AUTOMATIC: "Automatic",
  MANUAL_WIND: "Manual Wind",
  QUARTZ: "Quartz",
  SOLAR: "Solar",
  SPRING_DRIVE: "Spring Drive",
};

export const STRAP_LABELS: Record<StrapMaterialKey, string> = {
  STAINLESS_STEEL: "Stainless Steel",
  LEATHER: "Leather",
  RUBBER: "Rubber",
  TITANIUM: "Titanium",
  GOLD: "Gold",
  FABRIC: "Fabric",
  CERAMIC: "Ceramic",
};

export const GENDER_LABELS: Record<WatchGenderKey, string> = {
  MENS: "Men",
  WOMENS: "Women",
  UNISEX: "Unisex",
};

export const ORDER_STATUS_LABELS: Record<OrderStatusKey, string> = {
  PENDING_CONFIRMATION: "Pending Confirmation",
  CONFIRMED: "Confirmed",
  PACKED: "Packed & Inspected",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

export const ORDER_TIMELINE_STEPS: readonly OrderStatusKey[] = [
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatusKey, string> = {
  UNPAID: "Unpaid",
  PENDING: "Payment Pending",
  PAID: "Paid",
  FAILED: "Failed",
  REFUND_INITIATED: "Refund Initiated",
  REFUNDED: "Refunded",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodKey, string> = {
  ONLINE: "Online Payment (UPI / Card / Netbanking)",
  COD: "Cash on Delivery",
};

export const STOCK_MOVEMENT_REASON_LABELS: Record<StockMovementReasonKey, string> = {
  ONLINE_ORDER: "Online Order",
  COD_ORDER: "COD Order",
  ORDER_CANCELLED_RESTOCK: "Order Cancelled",
  IN_STORE_SALE: "In-Store Sale",
  RESTOCK: "Restock",
  MANUAL_ADJUSTMENT: "Manual Count",
  INITIAL_CATALOG: "Initial Stock",
};

export const SORT_OPTIONS: readonly { value: WatchSortKey; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "newest", label: "Newest Arrivals" },
];

export const CASE_SIZE_BUCKETS: readonly {
  value: CaseSizeBucket;
  label: string;
  min?: number;
  max?: number;
}[] = [
  { value: "under-36", label: "Under 36 mm", max: 35.9 },
  { value: "36-39", label: "36 – 39 mm", min: 36, max: 39.9 },
  { value: "40-plus", label: "40 mm & above", min: 40 },
];

export const PRICE_RANGE_PRESETS: readonly {
  id: string;
  label: string;
  minPaise?: number;
  maxPaise?: number;
}[] = [
  { id: "under-3l", label: "Under ₹3,00,000", maxPaise: 30000000 },
  { id: "3l-6l", label: "₹3,00,000 – ₹6,00,000", minPaise: 30000000, maxPaise: 60000000 },
  { id: "above-6l", label: "Above ₹6,00,000", minPaise: 60000000 },
];

export interface WatchCategoryMeta {
  slug: WatchCategorySlug;
  title: string;
  subtitle: string;
  imageUrl: string;
  imageAlt: string;
  watchSlugs: readonly string[];
}

export const WATCH_CATEGORIES: readonly WatchCategoryMeta[] = [
  {
    slug: "dress",
    title: "Dress",
    subtitle: "Slim proportions and refined dials for formal wear",
    imageUrl: "/images/cat-dress.jpg",
    imageAlt: "Silver sunburst mechanical dress watch on a warm alabaster plinth",
    watchSlugs: [
      "omega-constellation-co-axial-39-13110392002001",
      "grand-seiko-heritage-snowflake-sbga211",
      "grand-seiko-evolution-9-white-birch-slgh005",
      "grand-seiko-elegance-omiwatari-sbgy007",
      "tudor-1926-36mm-m91450-0001",
      "longines-master-collection-moonphase-l29094783",
      "longines-dolcevita-quartz-l52554710",
      "cartier-santos-de-cartier-medium-wssa0029",
      "cartier-tank-must-solarbeat-small-wsta0060",
    ],
  },
  {
    slug: "dive",
    title: "Dive",
    subtitle: "Unidirectional bezels rated 200 m to 300 m",
    imageUrl: "/images/cat-dive.jpg",
    imageAlt: "Stainless steel dive wristwatch with blue ceramic bezel on pale stone",
    watchSlugs: [
      "omega-seamaster-diver-300m-21030422003001",
      "tudor-black-bay-58-m79030n-0001",
      "tudor-pelagos-39-m25407n-0001",
    ],
  },
  {
    slug: "chronograph",
    title: "Chronograph",
    subtitle: "Column-wheel and Master Chronometer timing instruments",
    imageUrl: "/images/cat-chronograph.jpg",
    imageAlt: "Mechanical chronograph wristwatch with tachymeter bezel on alabaster surface",
    watchSlugs: [
      "omega-speedmaster-moonwatch-professional-31030425001001",
      "iwc-portugieser-chronograph-iw371605",
    ],
  },
  {
    slug: "pilot",
    title: "Pilot",
    subtitle: "High-legibility aviation and dual-time GMT instruments",
    imageUrl: "/images/cat-pilot.jpg",
    imageAlt: "Black-dial aviation pilot watch with leather strap on limestone plinth",
    watchSlugs: ["iwc-pilots-watch-mark-xx-iw328201", "longines-spirit-zulu-time-39-l38024536"],
  },
];

export const WATCH_CATEGORY_BY_SLUG: Record<WatchCategorySlug, WatchCategoryMeta> =
  Object.fromEntries(WATCH_CATEGORIES.map((category) => [category.slug, category])) as Record<
    WatchCategorySlug,
    WatchCategoryMeta
  >;

export interface BrandMeta {
  name: string;
  founded: number;
  origin: string;
  note: string;
}

export const BRAND_DIRECTORY: readonly BrandMeta[] = [
  {
    name: "Omega",
    founded: 1848,
    origin: "Biel/Bienne, Switzerland",
    note: "Co-Axial Master Chronometer movements certified for precision and magnetic resistance up to 15,000 gauss.",
  },
  {
    name: "Grand Seiko",
    founded: 1960,
    origin: "Morioka & Shiojiri, Japan",
    note: "Zaratsu-polished cases paired with Hi-Beat 9S mechanical and 9R Spring Drive calibers.",
  },
  {
    name: "Tudor",
    founded: 1926,
    origin: "Geneva, Switzerland",
    note: "COSC-certified manufacture movements engineered for daily robustness and classic tool-watch proportions.",
  },
  {
    name: "Longines",
    founded: 1832,
    origin: "Saint-Imier, Switzerland",
    note: "Classical dress complications, rectangular silhouettes, and silicon-regulated GMT chronometers.",
  },
  {
    name: "Cartier",
    founded: 1847,
    origin: "Paris, France",
    note: "Architectural square and rectangular cases recognized for Roman numeral dials and blued-steel hands.",
  },
  {
    name: "IWC Schaffhausen",
    founded: 1868,
    origin: "Schaffhausen, Switzerland",
    note: "Instrument-grade aviation watches and vertical-clutch chronographs built with soft-iron anti-magnetic protection.",
  },
];

export interface WatchGuideArticle {
  slug: string;
  kicker: string;
  title: string;
  readMinutes: number;
  summary: string;
  sections: readonly { heading: string; body: string }[];
}

export const WATCH_GUIDE_ARTICLES: readonly WatchGuideArticle[] = [
  {
    slug: "spring-drive-vs-mechanical",
    kicker: "Movements",
    title: "Automatic, Manual-Wind, and Spring Drive Explained",
    readMinutes: 4,
    summary:
      "How mainspring torque, escapement frequency, and quartz regulation shape daily accuracy, thickness, and service intervals.",
    sections: [
      {
        heading: "Automatic & Manual-Wind Mechanical",
        body: "Traditional mechanical calibers store energy in a coiled mainspring and release it via a balance wheel oscillating at 21,600 to 36,000 vibrations per hour. Manual-wind watches eliminate the winding rotor to keep case profiles slim and unobstructed through an exhibition caseback.",
      },
      {
        heading: "Spring Drive Regulation",
        body: "Developed by Seiko, Spring Drive still runs on a conventional mainspring and gear train, but replaces the ticking Swiss lever escapement with a Tri-Synchro Regulator. The result is a continuous gliding seconds hand and accuracy rated within ±15 seconds per month.",
      },
      {
        heading: "Quartz & Photovoltaic Solar",
        body: "Modern quartz and solar movements such as Cartier SolarBeat deliver grab-and-go precision without winding cycles, requiring minimal maintenance over multi-year intervals.",
      },
    ],
  },
  {
    slug: "choosing-case-diameter",
    kicker: "Fit & Proportion",
    title: "Selecting the Right Case Diameter and Lug-to-Lug Span",
    readMinutes: 3,
    summary:
      "Why bezel width, dial opening, and rectangular dimensions matter as much as the millimeter figure on a specification sheet.",
    sections: [
      {
        heading: "Beyond Diameter",
        body: "A 40 mm dive watch with a wide rotating bezel wears noticeably smaller than a 40 mm dress watch with a slim bezel and expansive dial. Square and rectangular references such as the Santos Medium (35.1 mm) and Tank Must Small (22.0 mm) carry visual presence well beyond their numerical width.",
      },
      {
        heading: "Wrist Balance Guide",
        body: "Sub-36 mm cases fit comfortably beneath tailored cuffs and slender wrists. 36–39 mm serves as a versatile everyday proportion across dress and dive styles, while 40–42 mm suits chronographs and instrument watches needing open sub-dial spacing.",
      },
    ],
  },
  {
    slug: "understanding-water-resistance",
    kicker: "Care & Ownership",
    title: "Reading Water-Resistance Ratings Correctly",
    readMinutes: 3,
    summary:
      "Practical limits for 30 m, 50 m, 100 m, and 300 m watches, and why gasket pressure checks matter before swimming.",
    sections: [
      {
        heading: "Static Pressure vs. Real Motion",
        body: "Ratings are measured in static laboratory conditions. A 30 m rating protects against accidental splashes and rain; 50 m tolerates light surface exposure. For regular swimming, choose a watch rated to at least 100 m, and look for a screw-down crown and 200–300 m rating for diving.",
      },
      {
        heading: "Annual Gasket Care",
        body: "Rubber seals age from heat, salt, and UV exposure. Never operate a chronograph pusher or pull out a crown underwater, and schedule a pressure test every 12 to 24 months with an authorized service center.",
      },
    ],
  },
];

export const GST_RATE_PERCENT = 18;

/**
 * Watches in India are displayed inclusive of GST (18%).
 * Extracts the tax component without inflating the authoritative checkout total.
 */
export function calculateGstInclusiveBreakdown(totalInclusivePaise: number): {
  basePaise: number;
  taxPaise: number;
  totalPaise: number;
} {
  const safeTotal = Math.max(0, Math.round(totalInclusivePaise));
  const taxPaise = Math.round((safeTotal * GST_RATE_PERCENT) / (100 + GST_RATE_PERCENT));
  return {
    basePaise: safeTotal - taxPaise,
    taxPaise,
    totalPaise: safeTotal,
  };
}

export function formatShortInrFromPaise(paise: number): string {
  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  return formatter.format(paise / 100);
}
