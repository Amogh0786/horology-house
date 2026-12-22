import "dotenv/config";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

const RUN_TAG = `inv_${randomUUID().slice(0, 8)}`;

let prisma: (typeof import("@/lib/db"))["prisma"];
let customerId = "";
let adminId = "";
let watchId = "";

function setSession(
  user: {
    id: string;
    role: "CUSTOMER" | "ADMIN";
    name: string;
    email: string;
    mfaEnabled?: boolean;
    mfaVerified?: boolean;
  } | null,
) {
  if (!user) {
    mockAuth.mockResolvedValue(null);
    return;
  }
  mockAuth.mockResolvedValue({
    user: {
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      mfaEnabled: user.mfaEnabled ?? false,
      mfaVerified: user.mfaVerified ?? false,
      sessionJti: `jti_${user.id}`,
    },
  });
}

beforeAll(async () => {
  const dbMod = await import("@/lib/db");
  prisma = dbMod.prisma;

  const { hashPassword } = await import("@/lib/password");
  const pwHash = await hashPassword("InventoryTestPass!2026");

  const [customer, admin, watch] = await Promise.all([
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_cust@horology.test`,
        name: "Inventory Customer",
        passwordHash: pwHash,
        role: "CUSTOMER",
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        email: `${RUN_TAG}_admin@horology.test`,
        name: "Inventory Admin",
        passwordHash: pwHash,
        role: "ADMIN",
        mfaEnabled: true,
        isActive: true,
      },
    }),
    prisma.watch.create({
      data: {
        slug: `${RUN_TAG}-watch`,
        sku: `${RUN_TAG.toUpperCase()}-SKU`,
        referenceNumber: "INV-TEST-01",
        brand: "TestMaison",
        name: "Inventory Test Reference",
        description: "Synthetic watch used for inventory tracker integration testing.",
        movement: "AUTOMATIC",
        caseSizeMm: "40.0",
        strapMaterial: "STAINLESS_STEEL",
        waterResistanceM: 100,
        gender: "MENS",
        mrpPaise: 4000000,
        sellingPricePaise: 3600000,
        stockQty: 2,
        isActive: true,
      },
    }),
  ]);

  customerId = customer.id;
  adminId = admin.id;
  watchId = watch.id;
});

afterAll(async () => {
  if (!prisma) return;
  await prisma.stockMovement.deleteMany({ where: { watchId } });
  await prisma.watch.deleteMany({ where: { id: watchId } });
  await prisma.user.deleteMany({ where: { id: { in: [customerId, adminId] } } });
  await prisma.$disconnect();
});

beforeEach(() => {
  mockAuth.mockReset();
});

describe("Admin Inventory Tracker & StockMovement Ledger", () => {
  it("enforces ADMIN + MFA RBAC on inventory GET and adjust POST", async () => {
    const { GET } = await import("@/app/api/admin/inventory/route");
    const { POST } = await import("@/app/api/admin/inventory/[id]/adjust/route");

    // Unauthenticated -> 401
    setSession(null);
    const unauthGet = await GET(new NextRequest("http://localhost:3000/api/admin/inventory"));
    expect(unauthGet.status).toBe(401);

    const unauthPost = await POST(
      new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "IN_STORE_SALE", quantity: 1 }),
      }),
      { params: Promise.resolve({ id: watchId }) },
    );
    expect(unauthPost.status).toBe(401);

    // Customer -> 403
    setSession({
      id: customerId,
      role: "CUSTOMER",
      name: "Inventory Customer",
      email: `${RUN_TAG}_cust@horology.test`,
    });
    const custGet = await GET(new NextRequest("http://localhost:3000/api/admin/inventory"));
    expect(custGet.status).toBe(403);

    const custPost = await POST(
      new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESTOCK", quantity: 5 }),
      }),
      { params: Promise.resolve({ id: watchId }) },
    );
    expect(custPost.status).toBe(403);

    // Admin without verified MFA -> 403
    setSession({
      id: adminId,
      role: "ADMIN",
      name: "Inventory Admin",
      email: `${RUN_TAG}_admin@horology.test`,
      mfaEnabled: true,
      mfaVerified: false,
    });
    const unmfaGet = await GET(new NextRequest("http://localhost:3000/api/admin/inventory"));
    expect(unmfaGet.status).toBe(403);
  });

  it("handles restock, in-store sale, manual count, strict validation, and atomic race prevention", async () => {
    const { GET } = await import("@/app/api/admin/inventory/route");
    const { POST } = await import("@/app/api/admin/inventory/[id]/adjust/route");

    setSession({
      id: adminId,
      role: "ADMIN",
      name: "Inventory Admin",
      email: `${RUN_TAG}_admin@horology.test`,
      mfaEnabled: true,
      mfaVerified: true,
    });

    // Reject unknown field (.strict())
    const badExtra = await POST(
      new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESTOCK", quantity: 1, unexpected: true }),
      }),
      { params: Promise.resolve({ id: watchId }) },
    );
    expect(badExtra.status).toBe(400);

    // Reject 0 quantity for in-store sale
    const badZero = await POST(
      new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "IN_STORE_SALE", quantity: 0 }),
      }),
      { params: Promise.resolve({ id: watchId }) },
    );
    expect(badZero.status).toBe(400);

    // Restock +3 -> 2 -> 5
    const restockRes = await POST(
      new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESTOCK", quantity: 3, note: "Supplier PO-101" }),
      }),
      { params: Promise.resolve({ id: watchId }) },
    );
    expect(restockRes.status).toBe(200);
    const restockBody = (await restockRes.json()) as {
      watch: { stockQty: number };
      movement: { deltaQty: number; previousQty: number; newQty: number; reason: string };
    };
    expect(restockBody.watch.stockQty).toBe(5);
    expect(restockBody.movement).toMatchObject({
      reason: "RESTOCK",
      deltaQty: 3,
      previousQty: 2,
      newQty: 5,
    });

    // Manual count set to 1 -> logs delta -4
    const setRes = await POST(
      new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MANUAL_ADJUSTMENT", quantity: 1, note: "Vault audit" }),
      }),
      { params: Promise.resolve({ id: watchId }) },
    );
    expect(setRes.status).toBe(200);
    const setBody = (await setRes.json()) as {
      watch: { stockQty: number };
      movement: { deltaQty: number; previousQty: number; newQty: number; reason: string };
    };
    expect(setBody.watch.stockQty).toBe(1);
    expect(setBody.movement).toMatchObject({
      reason: "MANUAL_ADJUSTMENT",
      deltaQty: -4,
      previousQty: 5,
      newQty: 1,
    });

    // Concurrent race: two simultaneous IN_STORE_SALE(1) when stockQty === 1 -> 1x 200, 1x 409
    const [raceA, raceB] = await Promise.all([
      POST(
        new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "IN_STORE_SALE", quantity: 1, note: "Counter A" }),
        }),
        { params: Promise.resolve({ id: watchId }) },
      ),
      POST(
        new NextRequest(`http://localhost:3000/api/admin/inventory/${watchId}/adjust`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "IN_STORE_SALE", quantity: 1, note: "Counter B" }),
        }),
        { params: Promise.resolve({ id: watchId }) },
      ),
    ]);
    const statuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const finalWatch = await prisma.watch.findUniqueOrThrow({ where: { id: watchId } });
    expect(finalWatch.stockQty).toBe(0);

    // GET inventory lists out-of-stock item & recorded movements
    const getRes = await GET(
      new NextRequest(
        `http://localhost:3000/api/admin/inventory?q=${RUN_TAG}&stockStatus=out_of_stock`,
      ),
    );
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as {
      items: { id: string; stockQty: number }[];
      movements: { watch: { id: string }; reason: string }[];
    };
    expect(getBody.items.some((i) => i.id === watchId && i.stockQty === 0)).toBe(true);
    const watchMovements = getBody.movements.filter((m) => m.watch.id === watchId);
    expect(watchMovements.length).toBe(3);
  });
});
