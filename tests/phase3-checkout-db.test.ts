import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const RUN_TAG = `t3_${randomUUID().slice(0, 8)}`;

let prisma: (typeof import("@/lib/db"))["prisma"];
let userAId = "";
let userBId = "";
let lowPriceWatchId = "";
let singleUnitWatchId = "";
let addressAId = "";

beforeAll(async () => {
  process.env.RAZORPAY_KEY_ID ??= "rzp_test_int_key";
  process.env.RAZORPAY_KEY_SECRET ??= "rzp_test_int_secret_987654321";
  process.env.RAZORPAY_WEBHOOK_SECRET ??= "whsec_test_int_secret_987654321";
  process.env.COD_MAX_PAISE ??= "2500000";

  const dbMod = await import("@/lib/db");
  prisma = dbMod.prisma;

  const { hashPassword } = await import("@/lib/password");
  const pwHash = await hashPassword("IntegrationPass!2026");

  const userA = await prisma.user.create({
    data: {
      email: `${RUN_TAG}_a@horology.test`,
      name: "Test Buyer A",
      passwordHash: pwHash,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      role: "CUSTOMER",
      isActive: true,
    },
  });
  const userB = await prisma.user.create({
    data: {
      email: `${RUN_TAG}_b@horology.test`,
      name: "Test Buyer B",
      passwordHash: pwHash,
      phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
      role: "CUSTOMER",
      isActive: true,
    },
  });
  userAId = userA.id;
  userBId = userB.id;

  const addrA = await prisma.address.create({
    data: {
      userId: userAId,
      fullName: "Test Buyer A",
      phone: userA.phone!,
      line1: "10 Test Residency",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      countryCode: "IN",
      isDefault: true,
    },
  });
  addressAId = addrA.id;

  const lowWatch = await prisma.watch.create({
    data: {
      slug: `${RUN_TAG}-strap-watch`,
      sku: `${RUN_TAG.toUpperCase()}-LOW`,
      referenceNumber: "TEST-COD-01",
      brand: "TestMaison",
      name: "Test Strap Watch",
      description: "Synthetic integration test timepiece priced under COD cap.",
      movement: "QUARTZ",
      caseSizeMm: "36.0",
      strapMaterial: "LEATHER",
      waterResistanceM: 30,
      gender: "UNISEX",
      mrpPaise: 2000000, // ₹20,000
      sellingPricePaise: 1800000, // ₹18,000
      stockQty: 3,
      isActive: true,
    },
  });
  const singleWatch = await prisma.watch.create({
    data: {
      slug: `${RUN_TAG}-single-watch`,
      sku: `${RUN_TAG.toUpperCase()}-ONE`,
      referenceNumber: "TEST-ONE-01",
      brand: "TestMaison",
      name: "Test Limited Watch",
      description: "Synthetic integration test timepiece with 2 units for race tests.",
      movement: "AUTOMATIC",
      caseSizeMm: "39.0",
      strapMaterial: "STAINLESS_STEEL",
      waterResistanceM: 100,
      gender: "MENS",
      mrpPaise: 5000000,
      sellingPricePaise: 4500000,
      stockQty: 2,
      isActive: true,
    },
  });
  lowPriceWatchId = lowWatch.id;
  singleUnitWatchId = singleWatch.id;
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
    await prisma.otpVerification.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  }
  await prisma.otpVerification.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
  await prisma.cart.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
  await prisma.address.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
  await prisma.watch.deleteMany({ where: { id: { in: [lowPriceWatchId, singleUnitWatchId] } } });
  await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
  await prisma.$disconnect();
});

describe("Phase 3 Transactional DB & Concurrency Invariants", () => {
  it("decrements stock exactly once when verify and webhook race simultaneously", async () => {
    const { confirmCapturedPaymentTx, createPendingOnlineOrderTx } =
      await import("@/repositories/checkout.repository");
    const { calculateGstInclusiveBreakdown } = await import("@/lib/catalog");
    const gst = calculateGstInclusiveBreakdown(4500000);

    const order = await createPendingOnlineOrderTx({
      orderNumber: `HH-T-${RUN_TAG.slice(3).toUpperCase()}-1`,
      userId: userAId,
      idempotencyKey: `idem_race_${RUN_TAG}_1`,
      subtotalPaise: gst.basePaise,
      shippingPaise: 0,
      taxPaise: gst.taxPaise,
      totalPaise: gst.totalPaise,
      shippingAddressSnapshot: {
        fullName: "Test Buyer A",
        line1: "10 Test Residency",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        countryCode: "IN",
      },
      items: [
        {
          watchId: singleUnitWatchId,
          watchTitleSnapshot: "TestMaison Test Limited Watch",
          skuSnapshot: `${RUN_TAG.toUpperCase()}-ONE`,
          unitPricePaise: 4500000,
          quantity: 1,
        },
      ],
    });

    const paymentId = `pay_race_${RUN_TAG}`;
    const [resVerify, resWebhook] = await Promise.all([
      confirmCapturedPaymentTx({
        orderId: order.id,
        userId: userAId,
        razorpayPaymentId: paymentId,
        source: "RAZORPAY_VERIFY",
        eventType: "payment.verified",
        providerEventId: `verify:${paymentId}`,
        amountPaise: gst.totalPaise,
        payload: { via: "verify" },
      }),
      confirmCapturedPaymentTx({
        orderId: order.id,
        userId: userAId,
        razorpayPaymentId: paymentId,
        source: "RAZORPAY_WEBHOOK",
        eventType: "payment.captured",
        providerEventId: `webhook:${paymentId}`,
        amountPaise: gst.totalPaise,
        payload: { via: "webhook" },
      }),
    ]);

    const confirmedCount = [resVerify, resWebhook].filter((r) => !r.alreadyConfirmed).length;
    expect(confirmedCount).toBe(1);

    const refreshedWatch = await prisma.watch.findUniqueOrThrow({
      where: { id: singleUnitWatchId },
    });
    expect(refreshedWatch.stockQty).toBe(1); // 2 -> 1 (NEVER 0!)

    // Enforce object-level ownership on getCustomerOrderByIdOrNumber
    const { getCustomerOrderByIdOrNumber } = await import("@/services/order.service");
    const owned = await getCustomerOrderByIdOrNumber(order.id, userAId);
    expect(owned.orderNumber).toBe(order.orderNumber);
    await expect(getCustomerOrderByIdOrNumber(order.id, userBId)).rejects.toThrow(/not found/i);
    await expect(getCustomerOrderByIdOrNumber(order.orderNumber, userBId)).rejects.toThrow(
      /not found/i,
    );
  });

  it("enforces COD OTP 3-attempt lockout, single-use binding, idempotency, and stock restock on cancel", async () => {
    const { hashPassword } = await import("@/lib/password");
    const { createCodOtpRecord } = await import("@/repositories/otp.repository");
    const { placeCodOrder, verifyCodVerificationOtp } = await import("@/services/checkout.service");
    const { adminUpdateOrderStatusTx } = await import("@/repositories/admin-order.repository");

    const userA = await prisma.user.findUniqueOrThrow({ where: { id: userAId } });
    const phone = userA.phone!;

    // Seed DB cart for userA with 1 low-price watch (₹18,000 <= ₹25,000 COD cap)
    const cart = await prisma.cart.upsert({
      where: { userId: userAId },
      update: {},
      create: { userId: userAId },
    });
    await prisma.cartItem.create({
      data: { cartId: cart.id, watchId: lowPriceWatchId, quantity: 1 },
    });

    // Lockout test: 3 wrong guesses exhaust OTP
    const badOtpHash = await hashPassword("654321");
    await createCodOtpRecord({
      userId: userAId,
      phone,
      otpHash: badOtpHash,
      expiresAt: new Date(Date.now() + 300_000),
      maxAttempts: 3,
    });
    await expect(
      verifyCodVerificationOtp({ userId: userAId, phone, otp: "111111" }),
    ).rejects.toThrow();
    await expect(
      verifyCodVerificationOtp({ userId: userAId, phone, otp: "222222" }),
    ).rejects.toThrow();
    await expect(
      verifyCodVerificationOtp({ userId: userAId, phone, otp: "333333" }),
    ).rejects.toThrow();
    await expect(
      verifyCodVerificationOtp({ userId: userAId, phone, otp: "654321" }),
    ).rejects.toThrow(/maximum/i);

    // Valid OTP verification + place COD order + idempotency replay + cross-user 409
    const validOtpHash = await hashPassword("246810");
    await createCodOtpRecord({
      userId: userAId,
      phone,
      otpHash: validOtpHash,
      expiresAt: new Date(Date.now() + 300_000),
      maxAttempts: 3,
    });
    const verified = await verifyCodVerificationOtp({ userId: userAId, phone, otp: "246810" });
    const idemKey = `idem_cod_${RUN_TAG}_123456`;

    const placed = await placeCodOrder({
      userId: userAId,
      idempotencyKey: idemKey,
      input: { addressId: addressAId, codVerificationToken: verified.codVerificationToken },
    });
    expect(placed.isReplay).toBe(false);
    expect(placed.order.orderStatus).toBe("PENDING_CONFIRMATION");
    expect(placed.order.paymentStatus).toBe("UNPAID");
    expect(placed.order.paymentMethod).toBe("COD");
    expect(placed.order.totalPaise).toBe(1800000);

    // Same user replay returns existing order idempotently
    const replayed = await placeCodOrder({
      userId: userAId,
      idempotencyKey: idemKey,
      input: { addressId: addressAId, codVerificationToken: verified.codVerificationToken },
    });
    expect(replayed.isReplay).toBe(true);
    expect(replayed.order.id).toBe(placed.order.id);

    // Cross-user replay rejected with ConflictError
    await expect(
      placeCodOrder({
        userId: userBId,
        idempotencyKey: idemKey,
        input: { addressId: addressAId, codVerificationToken: verified.codVerificationToken },
      }),
    ).rejects.toThrow(/already in use/i);

    // Stock decremented from 3 -> 2
    const afterPlace = await prisma.watch.findUniqueOrThrow({ where: { id: lowPriceWatchId } });
    expect(afterPlace.stockQty).toBe(2);

    // Single-use OTP cannot place a second order with a fresh idempotency key
    await prisma.cartItem.create({
      data: { cartId: cart.id, watchId: lowPriceWatchId, quantity: 1 },
    });
    await expect(
      placeCodOrder({
        userId: userAId,
        idempotencyKey: `idem_cod_${RUN_TAG}_reuse99`,
        input: { addressId: addressAId, codVerificationToken: verified.codVerificationToken },
      }),
    ).rejects.toThrow(/already been used/i);

    // Cancel restores stock exactly once (2 -> 3)
    await adminUpdateOrderStatusTx({
      orderId: placed.order.id,
      adminUserId: userBId,
      orderStatus: "CANCELLED",
    });
    await adminUpdateOrderStatusTx({
      orderId: placed.order.id,
      adminUserId: userBId,
      orderStatus: "CANCELLED",
    });
    const afterCancel = await prisma.watch.findUniqueOrThrow({ where: { id: lowPriceWatchId } });
    expect(afterCancel.stockQty).toBe(3);
  });
});
