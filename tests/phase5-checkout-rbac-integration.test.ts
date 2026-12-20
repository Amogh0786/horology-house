import "dotenv/config";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

const RUN_TAG = `t5_${randomUUID().slice(0, 8)}`;

let prisma: (typeof import("@/lib/db"))["prisma"];
let userAId = "";
let userBId = "";
let adminUserId = "";
let userAPhone = "";
let userBPhone = "";
let addressAId = "";
let addressBId = "";
let priceTestWatchId = "";
let lastUnitWatchId = "";
let idempWatchId = "";

function setSession(
  session: {
    id: string;
    role: "CUSTOMER" | "ADMIN";
    name: string;
    email: string;
    mfaEnabled?: boolean;
    mfaVerified?: boolean;
  } | null,
) {
  if (!session) {
    mockAuth.mockResolvedValue(null);
    return;
  }
  mockAuth.mockResolvedValue({
    user: {
      id: session.id,
      role: session.role,
      name: session.name,
      email: session.email,
      mfaEnabled: session.mfaEnabled ?? false,
      mfaVerified: session.mfaVerified ?? false,
      sessionJti: `jti_${session.id}`,
    },
  });
}

async function issueValidCodToken(userId: string, phone: string): Promise<string> {
  const { hashPassword } = await import("@/lib/password");
  const { createCodOtpRecord, markOtpConsumed } = await import("@/repositories/otp.repository");
  const { createCodVerificationToken } = await import("@/lib/totp");

  const otpRecord = await createCodOtpRecord({
    userId,
    phone,
    otpHash: await hashPassword("135790"),
    expiresAt: new Date(Date.now() + 300_000),
    maxAttempts: 3,
  });
  await markOtpConsumed(otpRecord.id);

  return createCodVerificationToken({
    userId,
    phone,
    otpVerificationId: otpRecord.id,
  });
}

beforeAll(async () => {
  process.env.RAZORPAY_KEY_ID ??= "rzp_test_int_key";
  process.env.RAZORPAY_KEY_SECRET ??= "rzp_test_int_secret_987654321";
  process.env.RAZORPAY_WEBHOOK_SECRET ??= "whsec_test_int_secret_987654321";
  process.env.COD_MAX_PAISE ??= "2500000";
  process.env.ENABLE_CHECKOUT = "true";
  process.env.ENABLE_COD = "true";
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  const dbMod = await import("@/lib/db");
  prisma = dbMod.prisma;

  const { hashPassword } = await import("@/lib/password");
  const pwHash = await hashPassword("IntegrationPass!2026");

  userAPhone = `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
  userBPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;

  const [userA, userB, adminUser] = await Promise.all([
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_a@horology.test`,
        name: "Phase 5 Buyer A",
        passwordHash: pwHash,
        phone: userAPhone,
        role: "CUSTOMER",
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_b@horology.test`,
        name: "Phase 5 Buyer B",
        passwordHash: pwHash,
        phone: userBPhone,
        role: "CUSTOMER",
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_admin@horology.test`,
        name: "Phase 5 Admin",
        passwordHash: pwHash,
        role: "ADMIN",
        mfaEnabled: true,
        isActive: true,
      },
    }),
  ]);

  userAId = userA.id;
  userBId = userB.id;
  adminUserId = adminUser.id;

  const [addrA, addrB] = await Promise.all([
    prisma.address.create({
      data: {
        userId: userAId,
        fullName: "Phase 5 Buyer A",
        phone: userAPhone,
        line1: "12 MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        countryCode: "IN",
        isDefault: true,
      },
    }),
    prisma.address.create({
      data: {
        userId: userBId,
        fullName: "Phase 5 Buyer B",
        phone: userBPhone,
        line1: "45 Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560038",
        countryCode: "IN",
        isDefault: true,
      },
    }),
  ]);
  addressAId = addrA.id;
  addressBId = addrB.id;

  const [priceWatch, lastWatch, idempWatch] = await Promise.all([
    prisma.watch.create({
      data: {
        slug: `${RUN_TAG}-price-watch`,
        sku: `${RUN_TAG.toUpperCase()}-PRC`,
        referenceNumber: "P5-PRICE-01",
        brand: "TestMaison",
        name: "Price Snapshot Watch",
        description: "Synthetic timepiece for price tampering & snapshot tests.",
        movement: "QUARTZ",
        caseSizeMm: "36.0",
        strapMaterial: "LEATHER",
        waterResistanceM: 30,
        gender: "UNISEX",
        mrpPaise: 2400000,
        sellingPricePaise: 1800000, // ₹18,000 initially
        stockQty: 5,
        isActive: true,
      },
    }),
    prisma.watch.create({
      data: {
        slug: `${RUN_TAG}-last-watch`,
        sku: `${RUN_TAG.toUpperCase()}-LST`,
        referenceNumber: "P5-LAST-01",
        brand: "TestMaison",
        name: "Last Unit Watch",
        description: "Synthetic timepiece with stockQty = 1 for race condition test.",
        movement: "AUTOMATIC",
        caseSizeMm: "38.0",
        strapMaterial: "STAINLESS_STEEL",
        waterResistanceM: 100,
        gender: "MENS",
        mrpPaise: 2200000,
        sellingPricePaise: 1500000, // ₹15,000 (COD eligible)
        stockQty: 1,
        isActive: true,
      },
    }),
    prisma.watch.create({
      data: {
        slug: `${RUN_TAG}-idemp-watch`,
        sku: `${RUN_TAG.toUpperCase()}-IDM`,
        referenceNumber: "P5-IDEM-01",
        brand: "TestMaison",
        name: "Idempotency Watch",
        description: "Synthetic timepiece for duplicate Idempotency-Key test.",
        movement: "MANUAL_WIND",
        caseSizeMm: "37.0",
        strapMaterial: "LEATHER",
        waterResistanceM: 30,
        gender: "UNISEX",
        mrpPaise: 2000000,
        sellingPricePaise: 1400000, // ₹14,000 (COD eligible)
        stockQty: 3,
        isActive: true,
      },
    }),
  ]);
  priceTestWatchId = priceWatch.id;
  lastUnitWatchId = lastWatch.id;
  idempWatchId = idempWatch.id;
});

beforeEach(async () => {
  const { resetMemoryRateLimitsForTest } = await import("@/lib/rate-limit");
  resetMemoryRateLimitsForTest();
  mockAuth.mockReset();
});

afterAll(async () => {
  if (!prisma) return;
  const orderIds = (
    await prisma.order.findMany({
      where: { userId: { in: [userAId, userBId, adminUserId] } },
      select: { id: true },
    })
  ).map((o) => o.id);

  if (orderIds.length > 0) {
    await prisma.paymentEvent.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.otpVerification.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  }
  await prisma.otpVerification.deleteMany({
    where: { userId: { in: [userAId, userBId, adminUserId] } },
  });
  await prisma.cart.deleteMany({ where: { userId: { in: [userAId, userBId, adminUserId] } } });
  await prisma.address.deleteMany({ where: { userId: { in: [userAId, userBId, adminUserId] } } });
  await prisma.watch.deleteMany({
    where: { id: { in: [priceTestWatchId, lastUnitWatchId, idempWatchId] } },
  });
  await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId, adminUserId] } } });
  await prisma.$disconnect();
});

describe("Phase 5 Route Integration: Pricing, RBAC, Concurrency & Idempotency", () => {
  it("rejects tampered client prices and charges authoritative DB price while preserving snapshots", async () => {
    const { POST: addToCartRoute } = await import("@/app/api/cart/items/route");
    const { POST: razorpayOrderRoute } = await import("@/app/api/checkout/razorpay/order/route");
    const { POST: codPlaceOrderRoute } = await import("@/app/api/checkout/cod/place-order/route");

    setSession({
      id: userAId,
      role: "CUSTOMER",
      name: "Phase 5 Buyer A",
      email: `${RUN_TAG}_a@horology.test`,
    });

    // Strict Zod schema rejects client-supplied price fields on cart & checkout APIs.
    const tamperedCart = await addToCartRoute(
      new NextRequest("http://localhost:3000/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ watchId: priceTestWatchId, quantity: 1, unitPricePaise: 100 }),
      }),
    );
    expect(tamperedCart.status).toBe(400);

    const tamperedOnline = await razorpayOrderRoute(
      new NextRequest("http://localhost:3000/api/checkout/razorpay/order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `idem_tamp_on_${RUN_TAG}`,
        },
        body: JSON.stringify({ addressId: addressAId, totalPaise: 100 }),
      }),
    );
    expect(tamperedOnline.status).toBe(400);

    const tamperedCod = await codPlaceOrderRoute(
      new NextRequest("http://localhost:3000/api/checkout/cod/place-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `idem_tamp_cod_${RUN_TAG}`,
        },
        body: JSON.stringify({
          addressId: addressAId,
          codVerificationToken: "dummy_token_1234567890",
          sellingPricePaise: 100,
        }),
      }),
    );
    expect(tamperedCod.status).toBe(400);

    // Legitimately add to cart, then raise DB price from ₹18,000 -> ₹21,000 BEFORE checkout.
    const okCart = await addToCartRoute(
      new NextRequest("http://localhost:3000/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ watchId: priceTestWatchId, quantity: 1 }),
      }),
    );
    expect(okCart.status).toBe(200);

    await prisma.watch.update({
      where: { id: priceTestWatchId },
      data: { sellingPricePaise: 2100000 },
    });

    const codToken = await issueValidCodToken(userAId, userAPhone);
    const placedRes = await codPlaceOrderRoute(
      new NextRequest("http://localhost:3000/api/checkout/cod/place-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `idem_price_ok_${RUN_TAG}`,
        },
        body: JSON.stringify({ addressId: addressAId, codVerificationToken: codToken }),
      }),
    );
    expect(placedRes.status).toBe(201);
    const placedJson = (await placedRes.json()) as {
      order: {
        id: string;
        orderNumber: string;
        totalPaise: number;
        items: { unitPricePaise: number }[];
      };
    };
    expect(placedJson.order.totalPaise).toBe(2100000);
    expect(placedJson.order.items[0]?.unitPricePaise).toBe(2100000);

    // Raising price again AFTER order creation must NOT mutate the historical snapshot.
    await prisma.watch.update({
      where: { id: priceTestWatchId },
      data: { sellingPricePaise: 2350000 },
    });

    const persisted = await prisma.order.findUniqueOrThrow({
      where: { id: placedJson.order.id },
      include: { items: true },
    });
    expect(persisted.totalPaise).toBe(2100000);
    expect(persisted.items[0]?.unitPricePaise).toBe(2100000);
  });

  it("returns 401/403 on /api/admin/* for unauth/customer/unverified-MFA and blocks cross-user order reads", async () => {
    const { GET: adminListWatches, POST: adminCreateWatch } =
      await import("@/app/api/admin/watches/route");
    const { PATCH: adminPatchWatch } = await import("@/app/api/admin/watches/[id]/route");
    const { GET: adminListOrders } = await import("@/app/api/admin/orders/route");
    const { PATCH: adminPatchOrderStatus } =
      await import("@/app/api/admin/orders/[id]/status/route");
    const { GET: customerOrderDetail } = await import("@/app/api/orders/[id]/route");

    // 1. Unauthenticated caller -> 401
    setSession(null);
    const unauthRes = await adminListWatches(
      new NextRequest("http://localhost:3000/api/admin/watches"),
    );
    expect(unauthRes.status).toBe(401);

    // 2. Non-admin CUSTOMER -> 403 on every admin route
    setSession({
      id: userAId,
      role: "CUSTOMER",
      name: "Phase 5 Buyer A",
      email: `${RUN_TAG}_a@horology.test`,
    });

    const [getWatches, postWatch, patchWatch, getOrders, patchStatus] = await Promise.all([
      adminListWatches(new NextRequest("http://localhost:3000/api/admin/watches")),
      adminCreateWatch(
        new NextRequest("http://localhost:3000/api/admin/watches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
      ),
      adminPatchWatch(
        new NextRequest(`http://localhost:3000/api/admin/watches/${priceTestWatchId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stockQty: 99 }),
        }),
        { params: Promise.resolve({ id: priceTestWatchId }) },
      ),
      adminListOrders(new NextRequest("http://localhost:3000/api/admin/orders")),
      adminPatchOrderStatus(
        new NextRequest(
          "http://localhost:3000/api/admin/orders/11111111-1111-4111-8111-111111111111/status",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderStatus: "CONFIRMED" }),
          },
        ),
        { params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }) },
      ),
    ]);

    expect(getWatches.status).toBe(403);
    expect(postWatch.status).toBe(403);
    expect(patchWatch.status).toBe(403);
    expect(getOrders.status).toBe(403);
    expect(patchStatus.status).toBe(403);

    // 3. Admin without MFA verification -> 403
    setSession({
      id: adminUserId,
      role: "ADMIN",
      name: "Phase 5 Admin",
      email: `${RUN_TAG}_admin@horology.test`,
      mfaEnabled: true,
      mfaVerified: false,
    });
    const noMfaRes = await adminListOrders(
      new NextRequest("http://localhost:3000/api/admin/orders"),
    );
    expect(noMfaRes.status).toBe(403);

    // 4. Customer B cannot read Customer A's order (by ID or orderNumber)
    const userAOrder = await prisma.order.findFirstOrThrow({
      where: { userId: userAId },
      orderBy: { createdAt: "desc" },
    });

    setSession({
      id: userAId,
      role: "CUSTOMER",
      name: "Phase 5 Buyer A",
      email: `${RUN_TAG}_a@horology.test`,
    });
    const ownerRes = await customerOrderDetail(
      new NextRequest(`http://localhost:3000/api/orders/${userAOrder.id}`),
      { params: Promise.resolve({ id: userAOrder.id }) },
    );
    expect(ownerRes.status).toBe(200);

    setSession({
      id: userBId,
      role: "CUSTOMER",
      name: "Phase 5 Buyer B",
      email: `${RUN_TAG}_b@horology.test`,
    });
    const intruderById = await customerOrderDetail(
      new NextRequest(`http://localhost:3000/api/orders/${userAOrder.id}`),
      { params: Promise.resolve({ id: userAOrder.id }) },
    );
    const intruderByNumber = await customerOrderDetail(
      new NextRequest(`http://localhost:3000/api/orders/${userAOrder.orderNumber}`),
      { params: Promise.resolve({ id: userAOrder.orderNumber }) },
    );
    expect(intruderById.status).toBe(404);
    expect(intruderByNumber.status).toBe(404);
  });

  it("allows exactly 1 success and 1 clean rejection when 2 buyers race for stockQty = 1", async () => {
    const { placeCodOrder } = await import("@/services/checkout.service");
    const { ConflictError } = await import("@/lib/errors");

    // Seed both carts with the single-unit watch (stockQty = 1)
    const [cartA, cartB] = await Promise.all([
      prisma.cart.upsert({ where: { userId: userAId }, update: {}, create: { userId: userAId } }),
      prisma.cart.upsert({ where: { userId: userBId }, update: {}, create: { userId: userBId } }),
    ]);
    await Promise.all([
      prisma.cartItem.deleteMany({ where: { cartId: { in: [cartA.id, cartB.id] } } }),
    ]);
    await Promise.all([
      prisma.cartItem.create({ data: { cartId: cartA.id, watchId: lastUnitWatchId, quantity: 1 } }),
      prisma.cartItem.create({ data: { cartId: cartB.id, watchId: lastUnitWatchId, quantity: 1 } }),
    ]);

    const [tokenA, tokenB] = await Promise.all([
      issueValidCodToken(userAId, userAPhone),
      issueValidCodToken(userBId, userBPhone),
    ]);

    const outcomes = await Promise.allSettled([
      placeCodOrder({
        userId: userAId,
        idempotencyKey: `idem_last_a_${RUN_TAG}`,
        input: { addressId: addressAId, codVerificationToken: tokenA },
      }),
      placeCodOrder({
        userId: userBId,
        idempotencyKey: `idem_last_b_${RUN_TAG}`,
        input: { addressId: addressBId, codVerificationToken: tokenB },
      }),
    ]);

    const successes = outcomes.filter((o) => o.status === "fulfilled");
    const failures = outcomes.filter((o) => o.status === "rejected");

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect((failures[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);
    expect(((failures[0] as PromiseRejectedResult).reason as Error).message).toMatch(/sold out/i);

    const watchAfter = await prisma.watch.findUniqueOrThrow({ where: { id: lastUnitWatchId } });
    expect(watchAfter.stockQty).toBe(0); // NEVER negative

    const orderCount = await prisma.orderItem.count({ where: { watchId: lastUnitWatchId } });
    expect(orderCount).toBe(1);
  });

  it("deduplicates concurrent and sequential requests sharing the same Idempotency-Key", async () => {
    const { POST: codPlaceOrderRoute } = await import("@/app/api/checkout/cod/place-order/route");

    setSession({
      id: userAId,
      role: "CUSTOMER",
      name: "Phase 5 Buyer A",
      email: `${RUN_TAG}_a@horology.test`,
    });

    const cartA = await prisma.cart.upsert({
      where: { userId: userAId },
      update: {},
      create: { userId: userAId },
    });
    await prisma.cartItem.deleteMany({ where: { cartId: cartA.id } });
    await prisma.cartItem.create({
      data: { cartId: cartA.id, watchId: idempWatchId, quantity: 1 },
    });

    const codToken = await issueValidCodToken(userAId, userAPhone);
    const sharedKey = `idem_dup_p5_${RUN_TAG}`;

    const makeReq = () =>
      codPlaceOrderRoute(
        new NextRequest("http://localhost:3000/api/checkout/cod/place-order", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": sharedKey,
          },
          body: JSON.stringify({ addressId: addressAId, codVerificationToken: codToken }),
        }),
      );

    // Concurrent duplicate submission
    const [res1, res2] = await Promise.all([makeReq(), makeReq()]);
    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 201]);

    const body1 = (await res1.json()) as { order: { id: string } };
    const body2 = (await res2.json()) as { order: { id: string } };
    expect(body1.order.id).toBe(body2.order.id);

    // Sequential replay
    const res3 = await makeReq();
    expect(res3.status).toBe(200);
    const body3 = (await res3.json()) as { isReplay: boolean; order: { id: string } };
    expect(body3.isReplay).toBe(true);
    expect(body3.order.id).toBe(body1.order.id);

    // Exactly 1 order persisted and stock decremented once (3 -> 2)
    const count = await prisma.order.count({ where: { idempotencyKey: sharedKey } });
    expect(count).toBe(1);
    const watchAfter = await prisma.watch.findUniqueOrThrow({ where: { id: idempWatchId } });
    expect(watchAfter.stockQty).toBe(2);
  });

  it("protects /api/admin/customers* with ADMIN+MFA and excludes passwordHash and mfaSecretEncrypted", async () => {
    const { GET: adminListCustomers } = await import("@/app/api/admin/customers/route");
    const { GET: adminGetCustomer } = await import("@/app/api/admin/customers/[id]/route");

    setSession(null);
    expect(
      (await adminListCustomers(new NextRequest("http://localhost:3000/api/admin/customers")))
        .status,
    ).toBe(401);

    setSession({
      id: userAId,
      role: "CUSTOMER",
      name: "Phase 5 Buyer A",
      email: `${RUN_TAG}_a@horology.test`,
    });
    expect(
      (await adminListCustomers(new NextRequest("http://localhost:3000/api/admin/customers")))
        .status,
    ).toBe(403);
    expect(
      (
        await adminGetCustomer(
          new NextRequest(`http://localhost:3000/api/admin/customers/${userAId}`),
          { params: Promise.resolve({ id: userAId }) },
        )
      ).status,
    ).toBe(403);

    setSession({
      id: adminUserId,
      role: "ADMIN",
      name: "Phase 5 Admin",
      email: `${RUN_TAG}_admin@horology.test`,
      mfaEnabled: true,
      mfaVerified: false,
    });
    expect(
      (await adminListCustomers(new NextRequest("http://localhost:3000/api/admin/customers")))
        .status,
    ).toBe(403);

    setSession({
      id: adminUserId,
      role: "ADMIN",
      name: "Phase 5 Admin",
      email: `${RUN_TAG}_admin@horology.test`,
      mfaEnabled: true,
      mfaVerified: true,
    });
    const listRes = await adminListCustomers(
      new NextRequest(`http://localhost:3000/api/admin/customers?q=${encodeURIComponent(RUN_TAG)}`),
    );
    expect(listRes.status).toBe(200);
    const listRaw = await listRes.text();
    expect(listRaw).not.toContain("passwordHash");
    expect(listRaw).not.toContain("mfaSecretEncrypted");
    const listJson = JSON.parse(listRaw) as {
      items: { id: string; email: string; addressCount: number; orderCount: number }[];
    };
    expect(listJson.items.some((u) => u.id === userAId)).toBe(true);

    const detailRes = await adminGetCustomer(
      new NextRequest(`http://localhost:3000/api/admin/customers/${userAId}`),
      { params: Promise.resolve({ id: userAId }) },
    );
    expect(detailRes.status).toBe(200);
    const detailRaw = await detailRes.text();
    expect(detailRaw).not.toContain("passwordHash");
    expect(detailRaw).not.toContain("mfaSecretEncrypted");
    const detailJson = JSON.parse(detailRaw) as {
      customer: { id: string; addresses: unknown[]; orders: unknown[] };
    };
    expect(detailJson.customer.id).toBe(userAId);
    expect(detailJson.customer.addresses.length).toBeGreaterThanOrEqual(1);
    expect(detailJson.customer.orders.length).toBeGreaterThanOrEqual(1);
  });
});
