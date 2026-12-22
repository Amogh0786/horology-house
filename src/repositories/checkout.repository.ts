import "server-only";
import type { PaymentEventSource, PaymentStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  CHECKOUT_RESERVATION_TTL_MS,
  WatchReservedError,
  expireAndCountReservedTx,
  lockWatchRowsTx,
  updateOrderReservationsStatusTx,
} from "@/repositories/stock-reservation.repository";

const orderWithDetailsInclude = {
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
    select: {
      id: true,
      source: true,
      eventType: true,
      providerEventId: true,
      previousPaymentStatus: true,
      newPaymentStatus: true,
      amountPaise: true,
      createdAt: true,
    },
  },
} satisfies Prisma.OrderInclude;

export class InsufficientStockError extends Error {
  constructor(
    public readonly watchId: string,
    public readonly sku: string,
  ) {
    super(`Insufficient stock for SKU ${sku}`);
    this.name = "InsufficientStockError";
  }
}

export class OtpClaimError extends Error {
  constructor(message = "OTP verification has already been used.") {
    super(message);
    this.name = "OtpClaimError";
  }
}

export async function findOrderByIdempotencyKey(idempotencyKey: string) {
  return prisma.order.findUnique({
    where: { idempotencyKey },
    include: orderWithDetailsInclude,
  });
}

export async function findOrderByRazorpayOrderId(razorpayOrderId: string) {
  return prisma.order.findUnique({
    where: { razorpayOrderId },
    include: orderWithDetailsInclude,
  });
}

export async function findOrderByRazorpayPaymentId(razorpayPaymentId: string) {
  return prisma.order.findUnique({
    where: { razorpayPaymentId },
    include: orderWithDetailsInclude,
  });
}

export async function findOrderByIdFull(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: orderWithDetailsInclude,
  });
}

export async function findPaymentEventByProviderEventId(providerEventId: string) {
  return prisma.paymentEvent.findUnique({
    where: { providerEventId },
    select: { id: true, orderId: true },
  });
}

export async function createPendingOnlineOrderTx(params: {
  orderNumber: string;
  userId: string;
  idempotencyKey: string;
  subtotalPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  shippingAddressSnapshot: Prisma.InputJsonValue;
  notes?: string;
  items: {
    watchId: string;
    watchTitleSnapshot: string;
    skuSnapshot: string;
    unitPricePaise: number;
    quantity: number;
  }[];
}) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    await lockWatchRowsTx(
      tx,
      params.items.map((item) => item.watchId),
    );

    // Reserve stock for 10 minutes before opening Razorpay so a second buyer cannot pay for the same unit.
    for (const item of params.items) {
      const watch = await tx.watch.findUnique({
        where: { id: item.watchId },
        select: { id: true, sku: true, stockQty: true, isActive: true },
      });
      if (!watch || !watch.isActive || watch.stockQty < item.quantity) {
        throw new InsufficientStockError(item.watchId, item.skuSnapshot);
      }
      const { reservedQty, earliestExpiresAt } = await expireAndCountReservedTx(tx, watch.id, now);
      const availableToReserve = watch.stockQty - reservedQty;
      if (availableToReserve < item.quantity) {
        throw new WatchReservedError(
          watch.id,
          watch.sku,
          reservedQty,
          Math.max(0, availableToReserve),
          earliestExpiresAt,
        );
      }
    }

    const expiresAt = new Date(now.getTime() + CHECKOUT_RESERVATION_TTL_MS);

    const order = await tx.order.create({
      data: {
        orderNumber: params.orderNumber,
        userId: params.userId,
        orderStatus: "PENDING_CONFIRMATION",
        paymentMethod: "ONLINE",
        paymentStatus: "PENDING",
        currency: "INR",
        subtotalPaise: params.subtotalPaise,
        shippingPaise: params.shippingPaise,
        taxPaise: params.taxPaise,
        totalPaise: params.totalPaise,
        idempotencyKey: params.idempotencyKey,
        shippingAddressSnapshot: params.shippingAddressSnapshot,
        notes: params.notes ?? null,
        items: {
          create: params.items,
        },
        paymentEvents: {
          create: {
            source: "RAZORPAY_VERIFY",
            eventType: "order.pending_online_payment",
            previousPaymentStatus: "UNPAID",
            newPaymentStatus: "PENDING",
            amountPaise: params.totalPaise,
            payload: { orderNumber: params.orderNumber },
          },
        },
        stockReservations: {
          create: params.items.map((item) => ({
            watchId: item.watchId,
            userId: params.userId,
            quantity: item.quantity,
            status: "ACTIVE" as const,
            expiresAt,
          })),
        },
      },
      include: orderWithDetailsInclude,
    });

    return order;
  });
}

export async function attachRazorpayOrderId(orderId: string, razorpayOrderId: string) {
  return prisma.order.update({
    where: { id: orderId },
    data: { razorpayOrderId },
    include: orderWithDetailsInclude,
  });
}

export async function confirmCapturedPaymentTx(params: {
  orderId: string;
  userId: string;
  razorpayPaymentId: string;
  source: PaymentEventSource;
  eventType: string;
  providerEventId: string;
  amountPaise: number;
  payload: Prisma.InputJsonValue;
}): Promise<{ alreadyConfirmed: boolean; order: Awaited<ReturnType<typeof findOrderByIdFull>> }> {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: params.orderId },
      include: { items: true },
    });
    if (!current) {
      return { alreadyConfirmed: false, order: null };
    }

    // Atomic exactly-once transition lock prevents double-decrement when verify & webhook race.
    const claimed = await tx.order.updateMany({
      where: {
        id: current.id,
        stockDecrementedAt: null,
      },
      data: {
        stockDecrementedAt: new Date(),
        paymentStatus: "PAID",
        orderStatus:
          current.orderStatus === "PENDING_CONFIRMATION" ? "CONFIRMED" : current.orderStatus,
        razorpayPaymentId: params.razorpayPaymentId,
      },
    });

    if (claimed.count === 0) {
      // Already confirmed earlier — record webhook event if unique, otherwise ignore cleanly.
      const existingEvent = await tx.paymentEvent.findUnique({
        where: { providerEventId: params.providerEventId },
        select: { id: true },
      });
      if (!existingEvent) {
        await tx.paymentEvent.create({
          data: {
            orderId: current.id,
            source: params.source,
            eventType: `${params.eventType}.duplicate_after_confirm`,
            providerEventId: params.providerEventId,
            previousPaymentStatus: current.paymentStatus,
            newPaymentStatus: current.paymentStatus,
            amountPaise: params.amountPaise,
            payload: params.payload,
          },
        });
      }
      const hydrated = await tx.order.findUnique({
        where: { id: current.id },
        include: orderWithDetailsInclude,
      });
      return { alreadyConfirmed: true, order: hydrated };
    }

    // Lock watch rows deterministically before decrementing physical stock and converting holds.
    await lockWatchRowsTx(
      tx,
      current.items.map((item) => item.watchId),
    );

    // Atomically decrement stock conditionally (WHERE id = ? AND stock_qty >= qty AND is_active = true).
    for (const item of current.items) {
      const updated = await tx.watch.updateMany({
        where: {
          id: item.watchId,
          isActive: true,
          stockQty: { gte: item.quantity },
        },
        data: {
          stockQty: { decrement: item.quantity },
        },
      });
      if (updated.count !== 1) {
        throw new InsufficientStockError(item.watchId, item.skuSnapshot);
      }
      const after = await tx.watch.findUnique({
        where: { id: item.watchId },
        select: { stockQty: true },
      });
      const newQty = after?.stockQty ?? 0;
      await tx.stockMovement.create({
        data: {
          watchId: item.watchId,
          orderId: current.id,
          actorUserId: params.userId,
          reason: "ONLINE_ORDER",
          deltaQty: -item.quantity,
          previousQty: newQty + item.quantity,
          newQty,
          note: `Order ${current.orderNumber} paid online`,
        },
      });
    }

    await updateOrderReservationsStatusTx(tx, current.id, "CONVERTED");

    await tx.paymentEvent.create({
      data: {
        orderId: current.id,
        source: params.source,
        eventType: params.eventType,
        providerEventId: params.providerEventId,
        previousPaymentStatus: current.paymentStatus,
        newPaymentStatus: "PAID",
        amountPaise: params.amountPaise,
        payload: params.payload,
      },
    });

    // Clear the buyer's persistent cart items once payment is confirmed.
    const cart = await tx.cart.findUnique({
      where: { userId: params.userId },
      select: { id: true },
    });
    if (cart) {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    const hydrated = await tx.order.findUnique({
      where: { id: current.id },
      include: orderWithDetailsInclude,
    });
    return { alreadyConfirmed: false, order: hydrated };
  });
}

export async function recordCapturedStockShortageTx(params: {
  orderId: string;
  razorpayPaymentId: string;
  source: PaymentEventSource;
  providerEventId: string;
  amountPaise: number;
  shortageSku: string;
  payload: Prisma.InputJsonValue;
}) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: params.orderId },
      select: { id: true, paymentStatus: true },
    });
    if (!current) {
      return null;
    }

    await tx.order.update({
      where: { id: current.id },
      data: {
        paymentStatus: "PAID",
        razorpayPaymentId: params.razorpayPaymentId,
        notes: `Attention: stock shortage on SKU ${params.shortageSku} during capture. Review for refund.`,
      },
    });

    await updateOrderReservationsStatusTx(tx, current.id, "EXPIRED");

    await tx.paymentEvent.upsert({
      where: { providerEventId: params.providerEventId },
      update: {},
      create: {
        orderId: current.id,
        source: params.source,
        eventType: "payment.captured_stock_shortage_refund_required",
        providerEventId: params.providerEventId,
        previousPaymentStatus: current.paymentStatus,
        newPaymentStatus: "PAID",
        amountPaise: params.amountPaise,
        payload: params.payload,
      },
    });

    return tx.order.findUnique({
      where: { id: current.id },
      include: orderWithDetailsInclude,
    });
  });
}

export async function recordPaymentFailureTx(params: {
  orderId: string;
  razorpayPaymentId: string;
  providerEventId: string;
  amountPaise: number;
  payload: Prisma.InputJsonValue;
}) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: params.orderId },
      select: { id: true, paymentStatus: true },
    });
    if (!current) {
      return null;
    }

    const canTransition = current.paymentStatus === "PENDING" || current.paymentStatus === "UNPAID";
    const nextStatus: PaymentStatus = canTransition ? "FAILED" : current.paymentStatus;

    if (canTransition) {
      await tx.order.update({
        where: { id: current.id },
        data: { paymentStatus: "FAILED" },
      });
      await updateOrderReservationsStatusTx(tx, current.id, "RELEASED");
    }

    await tx.paymentEvent.create({
      data: {
        orderId: current.id,
        source: "RAZORPAY_WEBHOOK",
        eventType: "payment.failed",
        providerEventId: params.providerEventId,
        previousPaymentStatus: current.paymentStatus,
        newPaymentStatus: nextStatus,
        amountPaise: params.amountPaise,
        payload: params.payload,
      },
    });

    return nextStatus;
  });
}

export async function recordRefundProcessedTx(params: {
  orderId: string;
  refundId: string;
  refundedAmountPaise: number;
  providerEventId: string;
  source: PaymentEventSource;
  payload: Prisma.InputJsonValue;
}) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: params.orderId },
      select: { id: true, paymentStatus: true },
    });
    if (!current) {
      return null;
    }

    const canTransition =
      current.paymentStatus === "PAID" || current.paymentStatus === "REFUND_INITIATED";
    if (canTransition) {
      await tx.order.update({
        where: { id: current.id },
        data: {
          paymentStatus: "REFUNDED",
          razorpayRefundId: params.refundId,
          refundedAmountPaise: params.refundedAmountPaise,
          refundedAt: new Date(),
        },
      });
    }

    await tx.paymentEvent.create({
      data: {
        orderId: current.id,
        source: params.source,
        eventType: "refund.processed",
        providerEventId: params.providerEventId,
        previousPaymentStatus: current.paymentStatus,
        newPaymentStatus: canTransition ? "REFUNDED" : current.paymentStatus,
        amountPaise: params.refundedAmountPaise,
        payload: params.payload,
      },
    });

    return tx.order.findUnique({
      where: { id: current.id },
      include: orderWithDetailsInclude,
    });
  });
}

export async function placeCodOrderTx(params: {
  orderNumber: string;
  userId: string;
  idempotencyKey: string;
  otpVerificationId: string;
  subtotalPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  shippingAddressSnapshot: Prisma.InputJsonValue;
  notes?: string;
  items: {
    watchId: string;
    watchTitleSnapshot: string;
    skuSnapshot: string;
    unitPricePaise: number;
    quantity: number;
  }[];
}) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();

    // Ensure OTP was verified, consumed, belongs to this user, and has never been bound to an order.
    const otpClaim = await tx.otpVerification.updateMany({
      where: {
        id: params.otpVerificationId,
        userId: params.userId,
        purpose: "COD_CONFIRMATION",
        consumedAt: { not: null },
        orderId: null,
      },
      data: {
        consumedAt: now,
      },
    });
    if (otpClaim.count !== 1) {
      throw new OtpClaimError();
    }

    // Lock watch rows deterministically so COD respects active 10-minute online checkout holds.
    await lockWatchRowsTx(
      tx,
      params.items.map((item) => item.watchId),
    );

    // Atomically reserve/decrement stock for every item.
    const decrements: { watchId: string; quantity: number; newQty: number }[] = [];
    for (const item of params.items) {
      const watch = await tx.watch.findUnique({
        where: { id: item.watchId },
        select: { id: true, sku: true, stockQty: true, isActive: true },
      });
      if (!watch || !watch.isActive || watch.stockQty < item.quantity) {
        throw new InsufficientStockError(item.watchId, item.skuSnapshot);
      }
      const { reservedQty, earliestExpiresAt } = await expireAndCountReservedTx(tx, watch.id, now);
      const availableToBuy = watch.stockQty - reservedQty;
      if (availableToBuy < item.quantity) {
        throw new WatchReservedError(
          watch.id,
          watch.sku,
          reservedQty,
          Math.max(0, availableToBuy),
          earliestExpiresAt,
        );
      }

      const updated = await tx.watch.updateMany({
        where: {
          id: item.watchId,
          isActive: true,
          stockQty: { gte: item.quantity },
        },
        data: {
          stockQty: { decrement: item.quantity },
        },
      });
      if (updated.count !== 1) {
        throw new InsufficientStockError(item.watchId, item.skuSnapshot);
      }
      const after = await tx.watch.findUnique({
        where: { id: item.watchId },
        select: { stockQty: true },
      });
      decrements.push({
        watchId: item.watchId,
        quantity: item.quantity,
        newQty: after?.stockQty ?? 0,
      });
    }

    const order = await tx.order.create({
      data: {
        orderNumber: params.orderNumber,
        userId: params.userId,
        orderStatus: "PENDING_CONFIRMATION",
        paymentMethod: "COD",
        paymentStatus: "UNPAID",
        currency: "INR",
        subtotalPaise: params.subtotalPaise,
        shippingPaise: params.shippingPaise,
        taxPaise: params.taxPaise,
        totalPaise: params.totalPaise,
        idempotencyKey: params.idempotencyKey,
        shippingAddressSnapshot: params.shippingAddressSnapshot,
        codOtpVerifiedAt: now,
        stockDecrementedAt: now,
        notes: params.notes ?? null,
        items: {
          create: params.items,
        },
        paymentEvents: {
          create: {
            source: "COD_SYSTEM",
            eventType: "cod.order_created",
            previousPaymentStatus: null,
            newPaymentStatus: "UNPAID",
            amountPaise: params.totalPaise,
            payload: { orderNumber: params.orderNumber, otpVerified: true },
          },
        },
      },
      include: orderWithDetailsInclude,
    });

    await tx.otpVerification.update({
      where: { id: params.otpVerificationId },
      data: { orderId: order.id },
    });

    if (decrements.length > 0) {
      await tx.stockMovement.createMany({
        data: decrements.map((d) => ({
          watchId: d.watchId,
          orderId: order.id,
          actorUserId: params.userId,
          reason: "COD_ORDER" as const,
          deltaQty: -d.quantity,
          previousQty: d.newQty + d.quantity,
          newQty: d.newQty,
          note: `COD order ${order.orderNumber} confirmed`,
        })),
      });
    }

    const cart = await tx.cart.findUnique({
      where: { userId: params.userId },
      select: { id: true },
    });
    if (cart) {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    return order;
  });
}
