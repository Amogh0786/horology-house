import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  MovementType,
  OrderStatus,
  PaymentEventSource,
  PaymentMethod,
  PaymentStatus,
  PrismaClient,
  StrapMaterial,
  UserRole,
  WatchGender,
} from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";

interface WatchSeed {
  slug: string;
  sku: string;
  referenceNumber: string;
  brand: string;
  name: string;
  description: string;
  movement: MovementType;
  caliber: string;
  powerReserveHours: number | null;
  caseSizeMm: string;
  caseMaterial: string;
  strapMaterial: StrapMaterial;
  crystalType: string;
  dialColor: string;
  waterResistanceM: number;
  gender: WatchGender;
  mrpPaise: number;
  sellingPricePaise: number;
  stockQty: number;
  isFeatured: boolean;
}

const WATCH_IMAGE_BY_SLUG: Record<string, string> = {
  "omega-speedmaster-moonwatch-professional-31030425001001":
    "/images/watches/omega-speedmaster-moonwatch-professional-31030425001001.jpg",
  "omega-seamaster-diver-300m-21030422003001":
    "/images/watches/omega-seamaster-diver-300m-21030422003001.jpg",
  "omega-constellation-co-axial-39-13110392002001":
    "/images/watches/omega-constellation-co-axial-39-13110392002001.jpg",
  "grand-seiko-heritage-snowflake-sbga211":
    "/images/watches/grand-seiko-heritage-snowflake-sbga211.jpg",
  "grand-seiko-evolution-9-white-birch-slgh005":
    "/images/watches/grand-seiko-heritage-snowflake-sbga211.jpg",
  "grand-seiko-elegance-omiwatari-sbgy007":
    "/images/watches/grand-seiko-elegance-omiwatari-sbgy007.jpg",
  "tudor-black-bay-58-m79030n-0001": "/images/watches/tudor-black-bay-58-m79030n-0001.jpg",
  "tudor-pelagos-39-m25407n-0001": "/images/watches/tudor-pelagos-39-m25407n-0001.jpg",
  "tudor-1926-36mm-m91450-0001":
    "/images/watches/omega-constellation-co-axial-39-13110392002001.jpg",
  "longines-spirit-zulu-time-39-l38024536": "/images/cat-pilot.jpg",
  "longines-master-collection-moonphase-l29094783": "/images/cat-dress.jpg",
  "longines-dolcevita-quartz-l52554710":
    "/images/watches/grand-seiko-elegance-omiwatari-sbgy007.jpg",
  "cartier-santos-de-cartier-medium-wssa0029":
    "/images/watches/omega-constellation-co-axial-39-13110392002001.jpg",
  "cartier-tank-must-solarbeat-small-wsta0060": "/images/cat-dress.jpg",
  "iwc-pilots-watch-mark-xx-iw328201": "/images/cat-pilot.jpg",
  "iwc-portugieser-chronograph-iw371605": "/images/cat-chronograph.jpg",
};

const PLACEHOLDER_IMAGE_URL = "/images/watch-placeholder.svg";

// Prices are stored in INR paise (1 INR = 100 paise).
const WATCH_CATALOG: readonly WatchSeed[] = [
  {
    slug: "omega-speedmaster-moonwatch-professional-31030425001001",
    sku: "OMG-31030425001001",
    referenceNumber: "310.30.42.50.01.001",
    brand: "Omega",
    name: "Speedmaster Moonwatch Professional",
    description:
      "Manual-wind Co-Axial Master Chronometer chronograph with stepped black dial, anodized aluminium bezel with dot over ninety, and brushed five-link stainless steel bracelet.",
    movement: MovementType.MANUAL_WIND,
    caliber: "Omega Co-Axial 3861",
    powerReserveHours: 50,
    caseSizeMm: "42.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Sapphire",
    dialColor: "Black",
    waterResistanceM: 50,
    gender: WatchGender.MENS,
    mrpPaise: 78500000,
    sellingPricePaise: 74500000,
    stockQty: 3,
    isFeatured: true,
  },
  {
    slug: "omega-seamaster-diver-300m-21030422003001",
    sku: "OMG-21030422003001",
    referenceNumber: "210.30.42.20.03.001",
    brand: "Omega",
    name: "Seamaster Diver 300M",
    description:
      "ISO-rated dive watch featuring a blue ceramic dial with laser-engraved wave motif, unidirectional ceramic bezel with white enamel diving scale, and helium escape valve at 10 o'clock.",
    movement: MovementType.AUTOMATIC,
    caliber: "Omega Co-Axial 8800",
    powerReserveHours: 55,
    caseSizeMm: "42.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Domed Sapphire",
    dialColor: "Blue",
    waterResistanceM: 300,
    gender: WatchGender.MENS,
    mrpPaise: 62000000,
    sellingPricePaise: 58900000,
    stockQty: 5,
    isFeatured: true,
  },
  {
    slug: "omega-constellation-co-axial-39-13110392002001",
    sku: "OMG-13110392002001",
    referenceNumber: "131.10.39.20.02.001",
    brand: "Omega",
    name: "Constellation Co-Axial Master Chronometer 39mm",
    description:
      "Integrated-bracelet dress watch displaying signature half-moon facets and bezel claws over a sun-brushed silvery dial with date aperture at 6 o'clock.",
    movement: MovementType.AUTOMATIC,
    caliber: "Omega Co-Axial 8800",
    powerReserveHours: 55,
    caseSizeMm: "39.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Domed Sapphire",
    dialColor: "Silver",
    waterResistanceM: 50,
    gender: WatchGender.UNISEX,
    mrpPaise: 64500000,
    sellingPricePaise: 61500000,
    stockQty: 2,
    isFeatured: false,
  },
  {
    slug: "grand-seiko-heritage-snowflake-sbga211",
    sku: "GSK-SBGA211",
    referenceNumber: "SBGA211",
    brand: "Grand Seiko",
    name: "Heritage Collection Snowflake",
    description:
      "High-intensity titanium case housing a textured white dial inspired by wind-swept snow in Nagano, paired with a tempered blue seconds hand driven by Spring Drive.",
    movement: MovementType.SPRING_DRIVE,
    caliber: "9R65",
    powerReserveHours: 72,
    caseSizeMm: "41.0",
    caseMaterial: "High-Intensity Titanium",
    strapMaterial: StrapMaterial.TITANIUM,
    crystalType: "Dual-Curved Sapphire",
    dialColor: "Snow White",
    waterResistanceM: 100,
    gender: WatchGender.MENS,
    mrpPaise: 57500000,
    sellingPricePaise: 54500000,
    stockQty: 4,
    isFeatured: true,
  },
  {
    slug: "grand-seiko-evolution-9-white-birch-slgh005",
    sku: "GSK-SLGH005",
    referenceNumber: "SLGH005",
    brand: "Grand Seiko",
    name: "Evolution 9 White Birch",
    description:
      "Hi-Beat 36,000 vph automatic timepiece powered by the dual-impulse escapement Calibre 9SA5, framed in Zaratsu-polished stainless steel with a vertically striated silver dial.",
    movement: MovementType.AUTOMATIC,
    caliber: "9SA5",
    powerReserveHours: 80,
    caseSizeMm: "40.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Box-Shaped Sapphire",
    dialColor: "Silver",
    waterResistanceM: 100,
    gender: WatchGender.MENS,
    mrpPaise: 82500000,
    sellingPricePaise: 78500000,
    stockQty: 2,
    isFeatured: false,
  },
  {
    slug: "grand-seiko-elegance-omiwatari-sbgy007",
    sku: "GSK-SBGY007",
    referenceNumber: "SBGY007",
    brand: "Grand Seiko",
    name: "Elegance Collection Omiwatari",
    description:
      "Slim manual-wind Spring Drive dress watch featuring a pale blue textured dial modeled on frozen Lake Suwa, with the power reserve indicator mounted on the exhibition caseback.",
    movement: MovementType.SPRING_DRIVE,
    caliber: "9R31",
    powerReserveHours: 72,
    caseSizeMm: "38.5",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.LEATHER,
    crystalType: "Dual-Curved Sapphire",
    dialColor: "Ice Blue",
    waterResistanceM: 30,
    gender: WatchGender.UNISEX,
    mrpPaise: 74500000,
    sellingPricePaise: 71000000,
    stockQty: 2,
    isFeatured: true,
  },
  {
    slug: "tudor-black-bay-58-m79030n-0001",
    sku: "TUD-M79030N-0001",
    referenceNumber: "M79030N-0001",
    brand: "Tudor",
    name: "Black Bay Fifty-Eight",
    description:
      "39mm stainless steel diver proportioned after 1950s reference watches, pairing a matte black gilt dial and red triangle bezel insert with a COSC-certified manufacture movement.",
    movement: MovementType.AUTOMATIC,
    caliber: "MT5402",
    powerReserveHours: 70,
    caseSizeMm: "39.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Domed Sapphire",
    dialColor: "Black",
    waterResistanceM: 200,
    gender: WatchGender.MENS,
    mrpPaise: 37800000,
    sellingPricePaise: 36200000,
    stockQty: 6,
    isFeatured: true,
  },
  {
    slug: "tudor-pelagos-39-m25407n-0001",
    sku: "TUD-M25407N-0001",
    referenceNumber: "M25407N-0001",
    brand: "Tudor",
    name: "Pelagos 39",
    description:
      "Grade 2 titanium diver with satin-brushed sunray black ceramic bezel, luminous monobloc ceramic hour markers, and T-fit rapid-adjustment clasp.",
    movement: MovementType.AUTOMATIC,
    caliber: "MT5400",
    powerReserveHours: 70,
    caseSizeMm: "39.0",
    caseMaterial: "Grade 2 Titanium",
    strapMaterial: StrapMaterial.TITANIUM,
    crystalType: "Flat Sapphire",
    dialColor: "Black",
    waterResistanceM: 200,
    gender: WatchGender.UNISEX,
    mrpPaise: 44500000,
    sellingPricePaise: 42800000,
    stockQty: 3,
    isFeatured: true,
  },
  {
    slug: "tudor-1926-36mm-m91450-0001",
    sku: "TUD-M91450-0001",
    referenceNumber: "M91450-0001",
    brand: "Tudor",
    name: "1926 36mm",
    description:
      "Classic three-hand watch with embossed silver dial, blue applied Arabic numerals and leaf hands, and a seven-link polished and satin-brushed steel bracelet.",
    movement: MovementType.AUTOMATIC,
    caliber: "T601",
    powerReserveHours: 38,
    caseSizeMm: "36.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Sapphire",
    dialColor: "Silver",
    waterResistanceM: 100,
    gender: WatchGender.WOMENS,
    mrpPaise: 20500000,
    sellingPricePaise: 19500000,
    stockQty: 5,
    isFeatured: false,
  },
  {
    slug: "longines-spirit-zulu-time-39-l38024536",
    sku: "LNG-L38024536",
    referenceNumber: "L3.802.4.53.6",
    brand: "Longines",
    name: "Spirit Zulu Time 39mm",
    description:
      "True GMT traveler's watch with independently adjustable local hour hand, bidirectional 24-hour ceramic bezel, silicon balance spring, and COSC chronometer certification.",
    movement: MovementType.AUTOMATIC,
    caliber: "L844.4",
    powerReserveHours: 72,
    caseSizeMm: "39.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Sapphire",
    dialColor: "Matte Black",
    waterResistanceM: 100,
    gender: WatchGender.MENS,
    mrpPaise: 29800000,
    sellingPricePaise: 28200000,
    stockQty: 4,
    isFeatured: false,
  },
  {
    slug: "longines-master-collection-moonphase-l29094783",
    sku: "LNG-L29094783",
    referenceNumber: "L2.909.4.78.3",
    brand: "Longines",
    name: "Master Collection Moonphase",
    description:
      "Silver barleycorn guilloche dial combining a pointer date sub-dial and moonphase complication at 6 o'clock, finished with blued steel hands and brown alligator leather strap.",
    movement: MovementType.AUTOMATIC,
    caliber: "L899",
    powerReserveHours: 72,
    caseSizeMm: "40.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.LEATHER,
    crystalType: "Sapphire",
    dialColor: "Silver Barleycorn",
    waterResistanceM: 30,
    gender: WatchGender.MENS,
    mrpPaise: 26500000,
    sellingPricePaise: 24900000,
    stockQty: 5,
    isFeatured: true,
  },
  {
    slug: "longines-dolcevita-quartz-l52554710",
    sku: "LNG-L52554710",
    referenceNumber: "L5.255.4.71.0",
    brand: "Longines",
    name: "DolceVita Quartz",
    description:
      "Rectangular Art Deco-inspired steel case with silver flinque dial, painted Roman numerals, small seconds counter at 6 o'clock, and stitched black leather strap.",
    movement: MovementType.QUARTZ,
    caliber: "L178",
    powerReserveHours: null,
    caseSizeMm: "20.8",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.LEATHER,
    crystalType: "Sapphire",
    dialColor: "Silver",
    waterResistanceM: 30,
    gender: WatchGender.WOMENS,
    mrpPaise: 15800000,
    sellingPricePaise: 14900000,
    stockQty: 7,
    isFeatured: false,
  },
  {
    slug: "cartier-santos-de-cartier-medium-wssa0029",
    sku: "CRT-WSSA0029",
    referenceNumber: "WSSA0029",
    brand: "Cartier",
    name: "Santos de Cartier Medium",
    description:
      "Square steel icon with exposed bezel screws, silvered opaline dial, blued-steel sword hands, seven-sided spinel crown, and tool-free QuickSwitch bracelet interchangeability.",
    movement: MovementType.AUTOMATIC,
    caliber: "1847 MC",
    powerReserveHours: 42,
    caseSizeMm: "35.1",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.STAINLESS_STEEL,
    crystalType: "Sapphire",
    dialColor: "Silvered Opaline",
    waterResistanceM: 100,
    gender: WatchGender.UNISEX,
    mrpPaise: 69500000,
    sellingPricePaise: 69500000,
    stockQty: 3,
    isFeatured: false,
  },
  {
    slug: "cartier-tank-must-solarbeat-small-wsta0060",
    sku: "CRT-WSTA0060",
    referenceNumber: "WSTA0060",
    brand: "Cartier",
    name: "Tank Must SolarBeat Small",
    description:
      "Photovoltaic Tank Must integrating invisible solar perforations beneath Roman numerals to power a long-life quartz movement, paired with a non-animal leather strap.",
    movement: MovementType.SOLAR,
    caliber: "SolarBeat Quartz",
    powerReserveHours: null,
    caseSizeMm: "22.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.LEATHER,
    crystalType: "Sapphire",
    dialColor: "Silvered",
    waterResistanceM: 30,
    gender: WatchGender.WOMENS,
    mrpPaise: 32500000,
    sellingPricePaise: 32500000,
    stockQty: 4,
    isFeatured: false,
  },
  {
    slug: "iwc-pilots-watch-mark-xx-iw328201",
    sku: "IWC-IW328201",
    referenceNumber: "IW328201",
    brand: "IWC Schaffhausen",
    name: "Pilot's Watch Mark XX",
    description:
      "Instrument-grade aviator watch featuring high-contrast black dial with 12 o'clock orientation triangle, soft-iron inner cage against magnetic fields, and EasX-CHANGE calfskin strap.",
    movement: MovementType.AUTOMATIC,
    caliber: "32111",
    powerReserveHours: 120,
    caseSizeMm: "40.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.LEATHER,
    crystalType: "Convex Sapphire",
    dialColor: "Black",
    waterResistanceM: 100,
    gender: WatchGender.MENS,
    mrpPaise: 51500000,
    sellingPricePaise: 49500000,
    stockQty: 4,
    isFeatured: true,
  },
  {
    slug: "iwc-portugieser-chronograph-iw371605",
    sku: "IWC-IW371605",
    referenceNumber: "IW371605",
    brand: "IWC Schaffhausen",
    name: "Portugieser Chronograph",
    description:
      "Column-wheel vertical chronograph displaying recessed totalizers at 6 and 12 o'clock, applied blue Arabic numerals, and quarter-second flange scale under a sapphire caseback.",
    movement: MovementType.AUTOMATIC,
    caliber: "69355",
    powerReserveHours: 46,
    caseSizeMm: "41.0",
    caseMaterial: "Stainless Steel",
    strapMaterial: StrapMaterial.LEATHER,
    crystalType: "Convex Sapphire",
    dialColor: "Silver-Plated",
    waterResistanceM: 30,
    gender: WatchGender.MENS,
    mrpPaise: 78000000,
    sellingPricePaise: 74900000,
    stockQty: 2,
    isFeatured: false,
  },
];

function resolveSeedPassword(envKey: string, devFallback: string): string {
  const fromEnv = process.env[envKey]?.trim();
  if (fromEnv && fromEnv.length >= 12) {
    return fromEnv;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(`${envKey} (min 12 chars) is required when seeding in production.`);
  }

  return devFallback;
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be set before running prisma/seed.ts.");
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const adminEmail = (
      process.env.SEED_ADMIN_EMAIL?.trim() || "admin@horology.local"
    ).toLowerCase();
    const customerEmail = (
      process.env.SEED_CUSTOMER_EMAIL?.trim() || "customer@horology.local"
    ).toLowerCase();

    const adminPasswordHash = await hashPassword(
      resolveSeedPassword("SEED_ADMIN_PASSWORD", "DevOnly!AdminPass2026"),
    );
    const customerPasswordHash = await hashPassword(
      resolveSeedPassword("SEED_CUSTOMER_PASSWORD", "DevOnly!CustomerPass2026"),
    );

    // Phase 2 auth enforces MFA enrollment before permitting ADMIN access to /admin.
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: {
        name: "Store Administrator",
        role: UserRole.ADMIN,
        isActive: true,
      },
      create: {
        email: adminEmail,
        name: "Store Administrator",
        passwordHash: adminPasswordHash,
        phone: "+919800000001",
        role: UserRole.ADMIN,
        mfaEnabled: false,
        isActive: true,
      },
    });

    const customer = await prisma.user.upsert({
      where: { email: customerEmail },
      update: {
        name: "Aarav Mehta",
        role: UserRole.CUSTOMER,
        isActive: true,
      },
      create: {
        email: customerEmail,
        name: "Aarav Mehta",
        passwordHash: customerPasswordHash,
        phone: "+919800000002",
        role: UserRole.CUSTOMER,
        mfaEnabled: false,
        isActive: true,
      },
    });

    const existingAddress = await prisma.address.findFirst({
      where: { userId: customer.id, label: "Home" },
    });

    if (!existingAddress) {
      await prisma.address.create({
        data: {
          userId: customer.id,
          label: "Home",
          fullName: "Aarav Mehta",
          phone: "+919800000002",
          line1: "42 Lavelle Road",
          line2: "Apt 7B",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          countryCode: "IN",
          isDefault: true,
        },
      });
    }

    for (const watch of WATCH_CATALOG) {
      const savedWatch = await prisma.watch.upsert({
        where: { slug: watch.slug },
        update: {
          sku: watch.sku,
          referenceNumber: watch.referenceNumber,
          brand: watch.brand,
          name: watch.name,
          description: watch.description,
          movement: watch.movement,
          caliber: watch.caliber,
          powerReserveHours: watch.powerReserveHours,
          caseSizeMm: watch.caseSizeMm,
          caseMaterial: watch.caseMaterial,
          strapMaterial: watch.strapMaterial,
          crystalType: watch.crystalType,
          dialColor: watch.dialColor,
          waterResistanceM: watch.waterResistanceM,
          gender: watch.gender,
          mrpPaise: watch.mrpPaise,
          sellingPricePaise: watch.sellingPricePaise,
          stockQty: watch.stockQty,
          isActive: true,
          isFeatured: watch.isFeatured,
        },
        create: {
          slug: watch.slug,
          sku: watch.sku,
          referenceNumber: watch.referenceNumber,
          brand: watch.brand,
          name: watch.name,
          description: watch.description,
          movement: watch.movement,
          caliber: watch.caliber,
          powerReserveHours: watch.powerReserveHours,
          caseSizeMm: watch.caseSizeMm,
          caseMaterial: watch.caseMaterial,
          strapMaterial: watch.strapMaterial,
          crystalType: watch.crystalType,
          dialColor: watch.dialColor,
          waterResistanceM: watch.waterResistanceM,
          gender: watch.gender,
          mrpPaise: watch.mrpPaise,
          sellingPricePaise: watch.sellingPricePaise,
          stockQty: watch.stockQty,
          isActive: true,
          isFeatured: watch.isFeatured,
        },
      });

      const imageUrl = WATCH_IMAGE_BY_SLUG[watch.slug] ?? PLACEHOLDER_IMAGE_URL;
      await prisma.watchImage.upsert({
        where: {
          watchId_sortOrder: {
            watchId: savedWatch.id,
            sortOrder: 0,
          },
        },
        update: {
          url: imageUrl,
          altText: `${watch.brand} ${watch.name} (${watch.referenceNumber})`,
          isPrimary: true,
        },
        create: {
          watchId: savedWatch.id,
          url: imageUrl,
          altText: `${watch.brand} ${watch.name} (${watch.referenceNumber})`,
          sortOrder: 0,
          isPrimary: true,
        },
      });
    }

    // Seed two idempotent sample customer orders for /account/orders and /track-order.
    const snowflake = await prisma.watch.findUnique({
      where: { slug: "grand-seiko-heritage-snowflake-sbga211" },
    });
    const blackBay = await prisma.watch.findUnique({
      where: { slug: "tudor-black-bay-58-m79030n-0001" },
    });

    const addressSnapshot = {
      fullName: "Aarav Mehta",
      phone: "+919800000002",
      line1: "42 Lavelle Road",
      line2: "Apt 7B",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      countryCode: "IN",
    };

    if (snowflake) {
      const totalPaise = snowflake.sellingPricePaise;
      const taxPaise = Math.round((totalPaise * 18) / 118);
      const subtotalPaise = totalPaise - taxPaise;
      const order1 = await prisma.order.upsert({
        where: { orderNumber: "HH-2026-1001" },
        update: {
          orderStatus: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.PAID,
          trackingNumber: "BD-IN-884129047",
          courierName: "Blue Dart Apex Insured",
        },
        create: {
          orderNumber: "HH-2026-1001",
          userId: customer.id,
          orderStatus: OrderStatus.DELIVERED,
          paymentMethod: PaymentMethod.ONLINE,
          paymentStatus: PaymentStatus.PAID,
          currency: "INR",
          subtotalPaise,
          shippingPaise: 0,
          taxPaise,
          totalPaise,
          idempotencyKey: "seed-order-hh-2026-1001",
          razorpayOrderId: "order_seed_1001",
          razorpayPaymentId: "pay_seed_1001",
          trackingNumber: "BD-IN-884129047",
          courierName: "Blue Dart Apex Insured",
          shippingAddressSnapshot: addressSnapshot,
        },
      });

      await prisma.orderItem.upsert({
        where: { orderId_watchId: { orderId: order1.id, watchId: snowflake.id } },
        update: {},
        create: {
          orderId: order1.id,
          watchId: snowflake.id,
          watchTitleSnapshot: `${snowflake.brand} ${snowflake.name}`,
          skuSnapshot: snowflake.sku,
          unitPricePaise: snowflake.sellingPricePaise,
          quantity: 1,
        },
      });

      await prisma.paymentEvent.upsert({
        where: { providerEventId: "evt_seed_1001_captured" },
        update: {},
        create: {
          orderId: order1.id,
          source: PaymentEventSource.RAZORPAY_VERIFY,
          eventType: "payment.captured",
          providerEventId: "evt_seed_1001_captured",
          previousPaymentStatus: PaymentStatus.PENDING,
          newPaymentStatus: PaymentStatus.PAID,
          amountPaise: totalPaise,
          payload: { method: "upi", seeded: true },
        },
      });
    }

    if (blackBay) {
      const totalPaise = blackBay.sellingPricePaise;
      const taxPaise = Math.round((totalPaise * 18) / 118);
      const subtotalPaise = totalPaise - taxPaise;
      const order2 = await prisma.order.upsert({
        where: { orderNumber: "HH-2026-1002" },
        update: {
          orderStatus: OrderStatus.SHIPPED,
          paymentStatus: PaymentStatus.PAID,
          trackingNumber: "BD-IN-884290315",
          courierName: "Blue Dart Apex Insured",
        },
        create: {
          orderNumber: "HH-2026-1002",
          userId: customer.id,
          orderStatus: OrderStatus.SHIPPED,
          paymentMethod: PaymentMethod.ONLINE,
          paymentStatus: PaymentStatus.PAID,
          currency: "INR",
          subtotalPaise,
          shippingPaise: 0,
          taxPaise,
          totalPaise,
          idempotencyKey: "seed-order-hh-2026-1002",
          razorpayOrderId: "order_seed_1002",
          razorpayPaymentId: "pay_seed_1002",
          trackingNumber: "BD-IN-884290315",
          courierName: "Blue Dart Apex Insured",
          shippingAddressSnapshot: addressSnapshot,
        },
      });

      await prisma.orderItem.upsert({
        where: { orderId_watchId: { orderId: order2.id, watchId: blackBay.id } },
        update: {},
        create: {
          orderId: order2.id,
          watchId: blackBay.id,
          watchTitleSnapshot: `${blackBay.brand} ${blackBay.name}`,
          skuSnapshot: blackBay.sku,
          unitPricePaise: blackBay.sellingPricePaise,
          quantity: 1,
        },
      });

      await prisma.paymentEvent.upsert({
        where: { providerEventId: "evt_seed_1002_captured" },
        update: {},
        create: {
          orderId: order2.id,
          source: PaymentEventSource.RAZORPAY_VERIFY,
          eventType: "payment.captured",
          providerEventId: "evt_seed_1002_captured",
          previousPaymentStatus: PaymentStatus.PENDING,
          newPaymentStatus: PaymentStatus.PAID,
          amountPaise: totalPaise,
          payload: { method: "card", seeded: true },
        },
      });
    }

    const brandCount = new Set(WATCH_CATALOG.map((w) => w.brand)).size;
    console.log(
      `Seed complete: 2 accounts (admin, customer), ${WATCH_CATALOG.length} watches across ${brandCount} brands, and 2 sample customer orders.`,
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
