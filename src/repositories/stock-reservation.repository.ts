import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export const CHECKOUT_RESERVATION_TTL_MS = 10 * 60 * 1000; // 10 minutes

export class WatchReservedError extends Error {
  constructor(
    public readonly watchId: string,
    public readonly sku: string,
    public readonly reservedQty: number,
    public readonly availableQty: number,
    public readonly earliestExpiresAt: Date | null,
  ) {
    super(`SKU ${sku} is temporarily reserved in another active checkout.`);
    this.name = "WatchReservedError";
  }
}

/**
 * Acquires row-level FOR UPDATE locks on Watch rows in deterministic sorted UUID order
 * to serialize stock reservations, captures, COD orders, and in-store sales without deadlocks.
 */
export async function lockWatchRowsTx(
  tx: Prisma.TransactionClient,
  watchIds: readonly string[],
): Promise<void> {
  const uniqueSorted = [...new Set(watchIds)].sort();
  for (const watchId of uniqueSorted) {
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM watches WHERE id = ${watchId}::uuid FOR UPDATE
    `;
  }
}

/**
 * Marks stale ACTIVE reservations as EXPIRED for a watch and returns the live reserved sum
 * plus earliest expiry timestamp (caller must already hold a FOR UPDATE lock on the Watch row).
 */
export async function expireAndCountReservedTx(
  tx: Prisma.TransactionClient,
  watchId: string,
  now: Date,
  excludeOrderId?: string,
): Promise<{ reservedQty: number; earliestExpiresAt: Date | null }> {
  await tx.stockReservation.updateMany({
    where: {
      watchId,
      status: "ACTIVE",
      expiresAt: { lte: now },
    },
    data: { status: "EXPIRED" },
  });

  const activeRows = await tx.stockReservation.findMany({
    where: {
      watchId,
      status: "ACTIVE",
      expiresAt: { gt: now },
      ...(excludeOrderId ? { orderId: { not: excludeOrderId } } : {}),
    },
    select: { quantity: true, expiresAt: true },
    orderBy: { expiresAt: "asc" },
  });

  let reservedQty = 0;
  for (const row of activeRows) {
    reservedQty += row.quantity;
  }

  return {
    reservedQty,
    earliestExpiresAt: activeRows[0]?.expiresAt ?? null,
  };
}

export async function updateOrderReservationsStatusTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  nextStatus: "CONVERTED" | "RELEASED" | "EXPIRED",
): Promise<void> {
  await tx.stockReservation.updateMany({
    where: { orderId, status: "ACTIVE" },
    data: { status: nextStatus },
  });
}

export async function releaseReservationsForOrder(orderId: string): Promise<void> {
  await prisma.stockReservation.updateMany({
    where: { orderId, status: "ACTIVE" },
    data: { status: "RELEASED" },
  });
}

export async function getActiveReservedQtyByWatchIds(
  watchIds: readonly string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (watchIds.length === 0) {
    return map;
  }
  const now = new Date();
  const groups = await prisma.stockReservation.groupBy({
    by: ["watchId"],
    where: {
      watchId: { in: [...new Set(watchIds)] },
      status: "ACTIVE",
      expiresAt: { gt: now },
    },
    _sum: { quantity: true },
  });

  for (const row of groups) {
    map.set(row.watchId, row._sum.quantity ?? 0);
  }
  return map;
}
