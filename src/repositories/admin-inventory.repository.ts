import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { AdminAdjustStockInput, AdminInventoryListQuery } from "@/validators/admin.validator";

const inventoryWatchSelect = {
  id: true,
  slug: true,
  sku: true,
  referenceNumber: true,
  brand: true,
  name: true,
  mrpPaise: true,
  sellingPricePaise: true,
  stockQty: true,
  isActive: true,
  updatedAt: true,
  images: {
    orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }],
    take: 1,
    select: { url: true, altText: true },
  },
} satisfies Prisma.WatchSelect;

const stockMovementInclude = {
  watch: {
    select: {
      id: true,
      brand: true,
      name: true,
      sku: true,
    },
  },
  order: {
    select: {
      id: true,
      orderNumber: true,
    },
  },
  actor: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  },
} satisfies Prisma.StockMovementInclude;

export class InventoryInsufficientStockError extends Error {
  constructor(
    public readonly watchId: string,
    public readonly sku: string,
    public readonly availableQty: number,
  ) {
    super(`Insufficient stock for SKU ${sku}`);
    this.name = "InventoryInsufficientStockError";
  }
}

export class InventoryConcurrentUpdateError extends Error {
  constructor() {
    super("Stock quantity changed while updating. Refresh and try again.");
    this.name = "InventoryConcurrentUpdateError";
  }
}

export async function adminListInventory(query: AdminInventoryListQuery) {
  const and: Prisma.WatchWhereInput[] = [];
  if (query.status === "active") {
    and.push({ isActive: true });
  } else if (query.status === "archived") {
    and.push({ isActive: false });
  }
  if (query.brand) {
    and.push({ brand: query.brand });
  }
  if (query.stockStatus === "in_stock") {
    and.push({ stockQty: { gt: 2 } });
  } else if (query.stockStatus === "low_stock") {
    and.push({ stockQty: { gte: 1, lte: 2 } });
  } else if (query.stockStatus === "out_of_stock") {
    and.push({ stockQty: 0 });
  }
  if (query.q) {
    and.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { brand: { contains: query.q, mode: "insensitive" } },
        { sku: { contains: query.q, mode: "insensitive" } },
        { referenceNumber: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.WatchWhereInput = and.length > 0 ? { AND: and } : {};
  const skip = (query.page - 1) * query.pageSize;
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [items, total, brandGroups, activeValuationRows, inStoreAgg, onlineAgg] = await Promise.all(
    [
      prisma.watch.findMany({
        where,
        select: inventoryWatchSelect,
        orderBy: [{ isActive: "desc" }, { stockQty: "asc" }, { brand: "asc" }, { name: "asc" }],
        skip,
        take: query.pageSize,
      }),
      prisma.watch.count({ where }),
      prisma.watch.groupBy({
        by: ["brand"],
        _count: { _all: true },
        orderBy: { brand: "asc" },
      }),
      prisma.watch.findMany({
        where: { isActive: true },
        select: { stockQty: true, sellingPricePaise: true, mrpPaise: true },
      }),
      prisma.stockMovement.aggregate({
        where: { reason: "IN_STORE_SALE", createdAt: { gte: thirtyDaysAgo } },
        _sum: { deltaQty: true },
      }),
      prisma.stockMovement.aggregate({
        where: { reason: { in: ["ONLINE_ORDER", "COD_ORDER"] }, createdAt: { gte: thirtyDaysAgo } },
        _sum: { deltaQty: true },
      }),
    ],
  );

  let totalUnits = 0;
  let totalSellingValuePaise = 0;
  let totalMrpValuePaise = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const row of activeValuationRows) {
    totalUnits += row.stockQty;
    totalSellingValuePaise += row.stockQty * row.sellingPricePaise;
    totalMrpValuePaise += row.stockQty * row.mrpPaise;
    if (row.stockQty === 0) {
      outOfStockCount += 1;
    } else if (row.stockQty <= 2) {
      lowStockCount += 1;
    }
  }

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    brands: brandGroups.map((g) => g.brand),
    summary: {
      totalUnits,
      totalSellingValuePaise,
      totalMrpValuePaise,
      lowStockCount,
      outOfStockCount,
      inStoreSold30d: Math.abs(inStoreAgg._sum.deltaQty ?? 0),
      onlineSold30d: Math.abs(onlineAgg._sum.deltaQty ?? 0),
    },
  };
}

export async function adminListRecentStockMovements(limit = 30) {
  return prisma.stockMovement.findMany({
    include: stockMovementInclude,
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function adminAdjustWatchStockTx(params: {
  watchId: string;
  adminUserId: string;
  input: AdminAdjustStockInput;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.watch.findUnique({
      where: { id: params.watchId },
      select: { id: true, sku: true, stockQty: true },
    });
    if (!existing) {
      return null;
    }

    const note = params.input.note?.trim() || null;

    if (params.input.action === "IN_STORE_SALE") {
      const qty = params.input.quantity;
      const updated = await tx.watch.updateMany({
        where: { id: existing.id, stockQty: { gte: qty } },
        data: { stockQty: { decrement: qty } },
      });
      if (updated.count !== 1) {
        const latest = await tx.watch.findUnique({
          where: { id: existing.id },
          select: { stockQty: true },
        });
        throw new InventoryInsufficientStockError(existing.id, existing.sku, latest?.stockQty ?? 0);
      }

      const after = await tx.watch.findUniqueOrThrow({
        where: { id: existing.id },
        select: inventoryWatchSelect,
      });
      const movement = await tx.stockMovement.create({
        data: {
          watchId: existing.id,
          actorUserId: params.adminUserId,
          reason: "IN_STORE_SALE",
          deltaQty: -qty,
          previousQty: after.stockQty + qty,
          newQty: after.stockQty,
          note: note ?? "Walk-in / in-store sale",
        },
        include: stockMovementInclude,
      });
      return { watch: after, movement };
    }

    if (params.input.action === "RESTOCK") {
      const qty = params.input.quantity;
      const after = await tx.watch.update({
        where: { id: existing.id },
        data: { stockQty: { increment: qty } },
        select: inventoryWatchSelect,
      });
      const movement = await tx.stockMovement.create({
        data: {
          watchId: existing.id,
          actorUserId: params.adminUserId,
          reason: "RESTOCK",
          deltaQty: qty,
          previousQty: after.stockQty - qty,
          newQty: after.stockQty,
          note: note ?? "Stock purchased / restocked",
        },
        include: stockMovementInclude,
      });
      return { watch: after, movement };
    }

    // MANUAL_ADJUSTMENT: optimistic concurrency check ensures physical count never clobbers a live online order.
    const targetQty = params.input.quantity;
    if (targetQty === existing.stockQty) {
      const currentWatch = await tx.watch.findUniqueOrThrow({
        where: { id: existing.id },
        select: inventoryWatchSelect,
      });
      return { watch: currentWatch, movement: null };
    }

    const updated = await tx.watch.updateMany({
      where: { id: existing.id, stockQty: existing.stockQty },
      data: { stockQty: targetQty },
    });
    if (updated.count !== 1) {
      throw new InventoryConcurrentUpdateError();
    }

    const after = await tx.watch.findUniqueOrThrow({
      where: { id: existing.id },
      select: inventoryWatchSelect,
    });
    const movement = await tx.stockMovement.create({
      data: {
        watchId: existing.id,
        actorUserId: params.adminUserId,
        reason: "MANUAL_ADJUSTMENT",
        deltaQty: targetQty - existing.stockQty,
        previousQty: existing.stockQty,
        newQty: targetQty,
        note: note ?? "Manual physical stock count",
      },
      include: stockMovementInclude,
    });
    return { watch: after, movement };
  });
}
