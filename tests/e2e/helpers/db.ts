import "dotenv/config";
import { createHmac, randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../../../src/generated/prisma/client";
import { hashPassword } from "../../../src/lib/password";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;

function decodeBase32(encoded: string): Buffer {
  const cleaned = encoded.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function computeTotpCode(secretBase32: string, timestampMs = Date.now()): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / TOTP_PERIOD_SECONDS);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);

  const digest = createHmac("sha1", key).update(counterBuf).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);

  return (binary % 10 ** TOTP_DIGITS).toString().padStart(TOTP_DIGITS, "0");
}

export function computeRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  secret: string;
}): string {
  return createHmac("sha256", params.secret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`, "utf8")
    .digest("hex");
}

export function createE2ePrisma() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required for Playwright E2E database setup.");
  }
  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });
  return {
    prisma,
    disconnect: async () => {
      await prisma.$disconnect();
      await pool.end();
    },
  };
}

export async function createSyntheticBuyer(prisma: PrismaClient, runTag: string, password: string) {
  const phone = `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
  const user = await prisma.user.create({
    data: {
      email: `${runTag}_buyer@horology.test`,
      name: "E2E Horology Buyer",
      passwordHash: await hashPassword(password),
      phone,
      role: "CUSTOMER",
      isActive: true,
    },
  });

  const address = await prisma.address.create({
    data: {
      userId: user.id,
      fullName: "E2E Horology Buyer",
      phone,
      line1: "22 Lavelle Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      countryCode: "IN",
      isDefault: true,
    },
  });

  return { user, address, phone };
}

export async function createSyntheticAdmin(prisma: PrismaClient, runTag: string, password: string) {
  return prisma.user.create({
    data: {
      email: `${runTag}_admin@horology.test`,
      name: "E2E Store Admin",
      passwordHash: await hashPassword(password),
      role: "ADMIN",
      mfaEnabled: false,
      isActive: true,
    },
  });
}

export async function createPendingRazorpayOrderForUser(params: {
  prisma: PrismaClient;
  userId: string;
  watchId: string;
  address: {
    fullName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    countryCode: string;
  };
}) {
  const watch = await params.prisma.watch.findUniqueOrThrow({
    where: { id: params.watchId },
    include: { images: { where: { isPrimary: true }, take: 1 } },
  });
  const totalPaise = watch.sellingPricePaise;
  const taxPaise = Math.round((totalPaise * 18) / 118);
  const subtotalPaise = totalPaise - taxPaise;
  const orderNumber = `HH-E2E-${randomBytes(3).toString("hex").toUpperCase()}`;
  const razorpayOrderId = `order_e2e_${randomBytes(6).toString("hex")}`;

  const order = await params.prisma.order.create({
    data: {
      orderNumber,
      userId: params.userId,
      orderStatus: "PENDING_CONFIRMATION",
      paymentMethod: "ONLINE",
      paymentStatus: "PENDING",
      currency: "INR",
      subtotalPaise,
      shippingPaise: 0,
      taxPaise,
      totalPaise,
      idempotencyKey: `idem_e2e_${randomBytes(8).toString("hex")}`,
      razorpayOrderId,
      shippingAddressSnapshot: params.address,
      items: {
        create: [
          {
            watchId: watch.id,
            watchTitleSnapshot: `${watch.brand} ${watch.name}`,
            skuSnapshot: watch.sku,
            unitPricePaise: totalPaise,
            quantity: 1,
          },
        ],
      },
      paymentEvents: {
        create: {
          source: "RAZORPAY_VERIFY",
          eventType: "order.pending_online_payment",
          previousPaymentStatus: "UNPAID",
          newPaymentStatus: "PENDING",
          amountPaise: totalPaise,
          payload: { orderNumber, e2eMocked: true },
        },
      },
    },
    include: { items: true },
  });

  return { order, razorpayOrderId };
}

export async function overrideLatestCodOtp(params: {
  prisma: PrismaClient;
  userId: string;
  phone: string;
  knownOtp: string;
}) {
  const latest = await params.prisma.otpVerification.findFirstOrThrow({
    where: {
      userId: params.userId,
      phone: params.phone,
      purpose: "COD_CONFIRMATION",
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  await params.prisma.otpVerification.update({
    where: { id: latest.id },
    data: { otpHash: await hashPassword(params.knownOtp) },
  });
}

export async function cleanupE2eEntities(
  prisma: PrismaClient,
  params: { userIds: string[]; watchIds: string[] },
) {
  if (params.userIds.length > 0) {
    const orderIds = (
      await prisma.order.findMany({
        where: { userId: { in: params.userIds } },
        select: { id: true },
      })
    ).map((o) => o.id);

    if (orderIds.length > 0) {
      await prisma.paymentEvent.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.otpVerification.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    }
    await prisma.otpVerification.deleteMany({ where: { userId: { in: params.userIds } } });
    await prisma.cart.deleteMany({ where: { userId: { in: params.userIds } } });
    await prisma.address.deleteMany({ where: { userId: { in: params.userIds } } });
  }

  if (params.watchIds.length > 0) {
    await prisma.watch.deleteMany({ where: { id: { in: params.watchIds } } });
  }

  if (params.userIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: params.userIds } } });
  }
}
