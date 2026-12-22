import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const RUN_TAG = `res_${randomUUID().slice(0, 8)}`;

let prisma: (typeof import("@/lib/db"))["prisma"];
let userAId = "";
let userBId = "";
let adminId = "";
let watchId = "";
let watchSlug = "";

beforeAll(async () => {
  const dbMod = await import("@/lib/db");
  prisma = dbMod.prisma;

  const { hashPassword } = await import("@/lib/password");
  const pwHash = await hashPassword("ReservationTestPass!2026");

  const [userA, userB, admin, watch] = await Promise.all([
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_a@horology.test`,
        name: "Reserve Buyer A",
        passwordHash: pwHash,
        phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
        role: "CUSTOMER",
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_b@horology.test`,
        name: "Reserve Buyer B",
        passwordHash: pwHash,
        phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
        role: "CUSTOMER",
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_admin@horology.test`,
        name: "Reserve Admin",
        passwordHash: pwHash,
        role: "ADMIN",
        mfaEnabled: true,
        isActive: true,
      },
    }),
    prisma.watch.create({
      data: {
        slug: `${RUN_TAG}-last-watch`,
        sku: `${RUN_TAG.toUpperCase()}-ONE`,
        referenceNumber: "RES-TEST-01",
        brand: "TestMaison",
        name: "Single Unit Hold Watch",
        description: "Synthetic watch with stockQty = 1 for reservation hold concurrency tests.",
        movement: "AUTOMATIC",
        caseSizeMm: "39.0",
        strapMaterial: "LEATHER",
        waterResistanceM: 50,
        gender: "UNISEX",
        mrpPaise: 2000000,
        sellingPricePaise: 1800000,
        stockQty: 1,
        isActive: true,
      },
    }),
  ]);

  userAId = userA.id;
  userBId = userB.id;
  adminId = admin.id;
  watchId = watch.id;
  watchSlug = watch.slug;
});

afterAll(async () => {
  if (!prisma) return;
  const orderIds = (
    await prisma.order.findMany({
      where: { userId: { in: [userAId, userBId] } },
      select: { id: true },
    })
  ).map((o) => o.id);

  if (orderIds.length > 0) {
    await prisma.paymentEvent.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.stockMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.stockReservation.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  }
  await prisma.stockMovement.deleteMany({ where: { watchId } });
  await prisma.stockReservation.deleteMany({ where: { watchId } });
  await prisma.otpVerification.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
  await prisma.watch.deleteMany({ where: { id: watchId } });
  await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId, adminId] } } });
  await prisma.$disconnect();
});

describe("10-Minute Checkout Stock Reservation Holds", () => {
  it("allows only 1 online hold at a time, blocks COD/shop sales, releases on failure, expires cleanly, and converts on capture", async () => {
    const {
      createPendingOnlineOrderTx,
      confirmCapturedPaymentTx,
      placeCodOrderTx,
      recordPaymentFailureTx,
    } = await import("@/repositories/checkout.repository");
    const { adminAdjustWatchStockTx } = await import("@/repositories/admin-inventory.repository");
    const { WatchReservedError } = await import("@/repositories/stock-reservation.repository");
    const { getWatchDetailBySlug } = await import("@/services/watch.service");
    const { hashPassword } = await import("@/lib/password");

    const shippingSnapshot = {
      fullName: "Test Buyer",
      phone: "+919800000001",
      line1: "1 Vault Street",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      countryCode: "IN",
    };

    const item = {
      watchId,
      watchTitleSnapshot: "TestMaison Single Unit Hold Watch",
      skuSnapshot: `${RUN_TAG.toUpperCase()}-ONE`,
      unitPricePaise: 1800000,
      quantity: 1,
    };

    // 1. Two buyers try to start online checkout at the exact same moment for stockQty = 1
    const [resA, resB] = await Promise.allSettled([
      createPendingOnlineOrderTx({
        orderNumber: `${RUN_TAG}-ORD-A`,
        userId: userAId,
        idempotencyKey: `${RUN_TAG}-idemp-a`,
        subtotalPaise: 1525424,
        shippingPaise: 0,
        taxPaise: 274576,
        totalPaise: 1800000,
        shippingAddressSnapshot: shippingSnapshot,
        items: [item],
      }),
      createPendingOnlineOrderTx({
        orderNumber: `${RUN_TAG}-ORD-B`,
        userId: userBId,
        idempotencyKey: `${RUN_TAG}-idemp-b`,
        subtotalPaise: 1525424,
        shippingPaise: 0,
        taxPaise: 274576,
        totalPaise: 1800000,
        shippingAddressSnapshot: shippingSnapshot,
        items: [item],
      }),
    ]);

    const fulfilled = [resA, resB].filter((r) => r.status === "fulfilled");
    const rejected = [resA, resB].filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(WatchReservedError);

    const firstOrder = (
      fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof createPendingOnlineOrderTx>>>
    ).value;

    // 2. Public storefront shows 0 available while hold is active
    const duringHold = await getWatchDetailBySlug(watchSlug);
    expect(duringHold.watch.stockQty).toBe(0);
    expect(duringHold.watch.stockStatus).toBe("OUT_OF_STOCK");

    // 3. In-store sale is blocked while hold is active
    await expect(
      adminAdjustWatchStockTx({
        watchId,
        adminUserId: adminId,
        input: { action: "IN_STORE_SALE", quantity: 1, note: "Walk-in attempt" },
      }),
    ).rejects.toBeInstanceOf(WatchReservedError);

    // 4. COD checkout is blocked while hold is active
    const otp = await prisma.otpVerification.create({
      data: {
        userId: userBId,
        phone: "+919700000002",
        purpose: "COD_CONFIRMATION",
        otpHash: await hashPassword("123456"),
        expiresAt: new Date(Date.now() + 300_000),
        maxAttempts: 3,
        consumedAt: new Date(),
      },
    });
    await expect(
      placeCodOrderTx({
        orderNumber: `${RUN_TAG}-COD-B`,
        userId: userBId,
        idempotencyKey: `${RUN_TAG}-idemp-cod-b`,
        otpVerificationId: otp.id,
        subtotalPaise: 1525424,
        shippingPaise: 0,
        taxPaise: 274576,
        totalPaise: 1800000,
        shippingAddressSnapshot: shippingSnapshot,
        items: [item],
      }),
    ).rejects.toBeInstanceOf(WatchReservedError);

    // 5. Payment failure releases hold immediately -> storefront shows 1 available again
    await recordPaymentFailureTx({
      orderId: firstOrder.id,
      razorpayPaymentId: `pay_fail_${RUN_TAG}`,
      providerEventId: `evt_fail_${RUN_TAG}`,
      amountPaise: 1800000,
      payload: { failed: true },
    });
    const afterRelease = await getWatchDetailBySlug(watchSlug);
    expect(afterRelease.watch.stockQty).toBe(1);

    // 6. Second online hold succeeds, expires past TTL, third buyer reclaims and captures -> CONVERTED & stockQty = 0
    const secondOrder = await createPendingOnlineOrderTx({
      orderNumber: `${RUN_TAG}-ORD-C`,
      userId: userBId,
      idempotencyKey: `${RUN_TAG}-idemp-c`,
      subtotalPaise: 1525424,
      shippingPaise: 0,
      taxPaise: 274576,
      totalPaise: 1800000,
      shippingAddressSnapshot: shippingSnapshot,
      items: [item],
    });
    await prisma.stockReservation.updateMany({
      where: { orderId: secondOrder.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const thirdOrder = await createPendingOnlineOrderTx({
      orderNumber: `${RUN_TAG}-ORD-D`,
      userId: userAId,
      idempotencyKey: `${RUN_TAG}-idemp-d`,
      subtotalPaise: 1525424,
      shippingPaise: 0,
      taxPaise: 274576,
      totalPaise: 1800000,
      shippingAddressSnapshot: shippingSnapshot,
      items: [item],
    });

    const expiredCheck = await prisma.stockReservation.findFirst({
      where: { orderId: secondOrder.id },
    });
    expect(expiredCheck?.status).toBe("EXPIRED");

    await confirmCapturedPaymentTx({
      orderId: thirdOrder.id,
      userId: userAId,
      razorpayPaymentId: `pay_ok_${RUN_TAG}`,
      source: "RAZORPAY_VERIFY",
      eventType: "payment.verified",
      providerEventId: `verify:${RUN_TAG}`,
      amountPaise: 1800000,
      payload: { ok: true },
    });

    const convertedCheck = await prisma.stockReservation.findFirst({
      where: { orderId: thirdOrder.id },
    });
    expect(convertedCheck?.status).toBe("CONVERTED");

    const finalWatch = await prisma.watch.findUniqueOrThrow({ where: { id: watchId } });
    expect(finalWatch.stockQty).toBe(0);
  });
});
