import "server-only";
import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { updateOrderReservationsStatusTx } from "@/repositories/stock-reservation.repository";
import type { AdminOrderListQuery } from "@/validators/admin.validator";

const adminOrderInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
    },
  },
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      watch: {
        select: {
          slug: true,
          brand: true,
          referenceNumber: true,
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { url: true, altText: true },
          },
        },
      },
    },
  },
  paymentEvents: {
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.OrderInclude;

export async function adminGetDashboardMetrics() {
  const [
    paidRevenueAgg,
    pendingConfirmationCount,
    codUnpaidCount,
    lowStockWatches,
    totalActiveWatches,
    recentOrders,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: { paymentStatus: "PAID" },
      _sum: { totalPaise: true },
      _count: { _all: true },
    }),
    prisma.order.count({
      where: { orderStatus: "PENDING_CONFIRMATION" },
    }),
    prisma.order.count({
      where: { paymentMethod: "COD", paymentStatus: "UNPAID" },
    }),
    prisma.watch.findMany({
      where: { isActive: true, stockQty: { lte: 2 } },
      select: { id: true, brand: true, name: true, sku: true, stockQty: true },
      orderBy: { stockQty: "asc" },
      take: 6,
    }),
    prisma.watch.count({ where: { isActive: true } }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        user: { select: { name: true, email: true } },
        _count: { select: { items: true } },
      },
    }),
  ]);

  return {
    paidRevenuePaise: paidRevenueAgg._sum.totalPaise ?? 0,
    paidOrdersCount: paidRevenueAgg._count._all,
    pendingConfirmationCount,
    codUnpaidCount,
    totalActiveWatches,
    lowStockWatches,
    recentOrders,
  };
}

export async function adminListOrders(query: AdminOrderListQuery) {
  const and: Prisma.OrderWhereInput[] = [];
  if (query.paymentMethod) {
    and.push({ paymentMethod: query.paymentMethod });
  }
  if (query.orderStatus) {
    and.push({ orderStatus: query.orderStatus });
  }
  if (query.paymentStatus) {
    and.push({ paymentStatus: query.paymentStatus });
  }
  if (query.q) {
    and.push({
      OR: [
        { orderNumber: { contains: query.q, mode: "insensitive" } },
        { trackingNumber: { contains: query.q, mode: "insensitive" } },
        { user: { email: { contains: query.q, mode: "insensitive" } } },
        { user: { name: { contains: query.q, mode: "insensitive" } } },
      ],
    });
  }

  const where: Prisma.OrderWhereInput = and.length > 0 ? { AND: and } : {};
  const skip = (query.page - 1) * query.pageSize;

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: adminOrderInclude,
      orderBy: { createdAt: "desc" },
      skip,
      take: query.pageSize,
    }),
    prisma.order.count({ where }),
  ]);

  return { items, total, page: query.page, pageSize: query.pageSize };
}

export async function adminFindOrderById(id: string) {
  return prisma.order.findUnique({
    where: { id },
    include: adminOrderInclude,
  });
}

export async function adminUpdateOrderStatusTx(params: {
  orderId: string;
  adminUserId: string;
  orderStatus: OrderStatus;
  courierName?: string | null;
  trackingNumber?: string | null;
  notes?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { items: true },
    });
    if (!current) {
      return null;
    }

    const shouldRestoreStock =
      params.orderStatus === "CANCELLED" &&
      current.stockDecrementedAt !== null &&
      current.stockRestoredAt === null;

    if (params.orderStatus === "CANCELLED") {
      await updateOrderReservationsStatusTx(tx, current.id, "RELEASED");
    }

    if (shouldRestoreStock) {
      const restockClaim = await tx.order.updateMany({
        where: { id: current.id, stockRestoredAt: null },
        data: { stockRestoredAt: new Date() },
      });
      if (restockClaim.count === 1) {
        for (const item of current.items) {
          const updatedWatch = await tx.watch.update({
            where: { id: item.watchId },
            data: { stockQty: { increment: item.quantity } },
            select: { stockQty: true },
          });
          await tx.stockMovement.create({
            data: {
              watchId: item.watchId,
              orderId: current.id,
              actorUserId: params.adminUserId,
              reason: "ORDER_CANCELLED_RESTOCK",
              deltaQty: item.quantity,
              previousQty: updatedWatch.stockQty - item.quantity,
              newQty: updatedWatch.stockQty,
              note: `Order ${current.orderNumber} cancelled`,
            },
          });
        }
      }
    }

    await tx.order.update({
      where: { id: current.id },
      data: {
        orderStatus: params.orderStatus,
        ...(params.courierName !== undefined ? { courierName: params.courierName } : {}),
        ...(params.trackingNumber !== undefined ? { trackingNumber: params.trackingNumber } : {}),
        ...(params.notes !== undefined ? { notes: params.notes } : {}),
      },
    });

    await tx.paymentEvent.create({
      data: {
        orderId: current.id,
        source: "ADMIN_MANUAL",
        eventType: `order.status_changed:${params.orderStatus}`,
        previousPaymentStatus: current.paymentStatus,
        newPaymentStatus: current.paymentStatus,
        amountPaise: current.totalPaise,
        payload: {
          adminUserId: params.adminUserId,
          previousOrderStatus: current.orderStatus,
          newOrderStatus: params.orderStatus,
          courierName: params.courierName ?? current.courierName,
          trackingNumber: params.trackingNumber ?? current.trackingNumber,
          stockRestored: shouldRestoreStock,
        },
      },
    });

    return tx.order.findUnique({
      where: { id: current.id },
      include: adminOrderInclude,
    });
  });
}

export async function adminMarkCodPaidTx(params: { orderId: string; adminUserId: string }) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: params.orderId },
      select: {
        id: true,
        paymentMethod: true,
        orderStatus: true,
        paymentStatus: true,
        totalPaise: true,
      },
    });
    if (!current) {
      return null;
    }

    await tx.order.update({
      where: { id: current.id },
      data: { paymentStatus: "PAID" },
    });

    await tx.paymentEvent.create({
      data: {
        orderId: current.id,
        source: "ADMIN_MANUAL",
        eventType: "cod.collected_on_delivery",
        previousPaymentStatus: current.paymentStatus,
        newPaymentStatus: "PAID",
        amountPaise: current.totalPaise,
        payload: {
          adminUserId: params.adminUserId,
          collectedAt: new Date().toISOString(),
        },
      },
    });

    return tx.order.findUnique({
      where: { id: current.id },
      include: adminOrderInclude,
    });
  });
}

export async function adminRecordRefundInitiatedTx(params: {
  orderId: string;
  adminUserId: string;
  refundId: string;
  amountPaise: number;
  isProcessed: boolean;
  reason: string;
}) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: params.orderId },
      select: { id: true, paymentStatus: true },
    });
    if (!current) {
      return null;
    }

    const nextStatus = params.isProcessed ? "REFUNDED" : "REFUND_INITIATED";

    await tx.order.update({
      where: { id: current.id },
      data: {
        paymentStatus: nextStatus,
        razorpayRefundId: params.refundId,
        refundedAmountPaise: params.amountPaise,
        ...(params.isProcessed ? { refundedAt: new Date() } : {}),
      },
    });

    await tx.paymentEvent.create({
      data: {
        orderId: current.id,
        source: "ADMIN_MANUAL",
        eventType: params.isProcessed ? "refund.processed" : "refund.initiated",
        providerEventId: `admin-refund:${params.refundId}`,
        previousPaymentStatus: current.paymentStatus,
        newPaymentStatus: nextStatus,
        amountPaise: params.amountPaise,
        payload: {
          adminUserId: params.adminUserId,
          refundId: params.refundId,
          reason: params.reason,
        },
      },
    });

    return tx.order.findUnique({
      where: { id: current.id },
      include: adminOrderInclude,
    });
  });
}
