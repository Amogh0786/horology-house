import "server-only";
import type { OrderStatusKey, PaymentMethodKey, PaymentStatusKey } from "@/lib/catalog";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
} from "@/lib/errors";
import { logger } from "@/lib/logger";
import { canTransitionOrderStatus, canTransitionPaymentStatus } from "@/lib/order-state";
import { getRazorpayClient } from "@/lib/razorpay";
import {
  adminFindOrderById,
  adminGetDashboardMetrics,
  adminListOrders,
  adminMarkCodPaidTx,
  adminRecordRefundInitiatedTx,
  adminUpdateOrderStatusTx,
} from "@/repositories/admin-order.repository";
import {
  adminAddWatchImage,
  adminArchiveWatch,
  adminCreateWatch,
  adminDeleteWatchImage,
  adminFindWatchById,
  adminListWatches,
  adminUpdateWatch,
  adminUpdateWatchImage,
} from "@/repositories/admin-watch.repository";
import type {
  AdminCreateWatchInput,
  AdminOrderListQuery,
  AdminRefundOrderInput,
  AdminUpdateOrderStatusInput,
  AdminUpdateWatchInput,
} from "@/validators/admin.validator";
import {
  shippingAddressSnapshotSchema,
  type ShippingAddressSnapshot,
} from "@/validators/order.validator";

export interface AdminWatchDto {
  id: string;
  slug: string;
  sku: string;
  referenceNumber: string;
  brand: string;
  name: string;
  description: string;
  movement: string;
  caliber: string | null;
  powerReserveHours: number | null;
  caseSizeMm: number;
  caseMaterial: string | null;
  strapMaterial: string;
  crystalType: string | null;
  dialColor: string | null;
  waterResistanceM: number;
  gender: string;
  mrpPaise: number;
  sellingPricePaise: number;
  stockQty: number;
  isActive: boolean;
  isFeatured: boolean;
  updatedAt: string;
  images: {
    id: string;
    url: string;
    altText: string;
    sortOrder: number;
    isPrimary: boolean;
  }[];
}

export interface AdminOrderDto {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatusKey;
  paymentMethod: PaymentMethodKey;
  paymentStatus: PaymentStatusKey;
  currency: string;
  subtotalPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
  refundedAmountPaise: number | null;
  refundedAt: string | null;
  stockDecrementedAt: string | null;
  stockRestoredAt: string | null;
  trackingNumber: string | null;
  courierName: string | null;
  notes: string | null;
  shippingAddress: ShippingAddressSnapshot;
  customer: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
  createdAt: string;
  updatedAt: string;
  items: {
    id: string;
    watchId: string;
    watchSlug: string;
    watchBrand: string;
    watchTitleSnapshot: string;
    skuSnapshot: string;
    unitPricePaise: number;
    quantity: number;
    lineTotalPaise: number;
    thumbnailUrl: string;
  }[];
  paymentEvents: {
    id: string;
    source: string;
    eventType: string;
    providerEventId: string | null;
    previousPaymentStatus: PaymentStatusKey | null;
    newPaymentStatus: PaymentStatusKey | null;
    amountPaise: number | null;
    payload: Record<string, unknown>;
    createdAt: string;
  }[];
}

type RawAdminWatch = NonNullable<Awaited<ReturnType<typeof adminFindWatchById>>>;
type RawAdminOrder = NonNullable<Awaited<ReturnType<typeof adminFindOrderById>>>;

function serializeAdminWatch(watch: RawAdminWatch): AdminWatchDto {
  return {
    id: watch.id,
    slug: watch.slug,
    sku: watch.sku,
    referenceNumber: watch.referenceNumber,
    brand: watch.brand,
    name: watch.name,
    description: watch.description,
    movement: watch.movement,
    caliber: watch.caliber,
    powerReserveHours: watch.powerReserveHours,
    caseSizeMm: Number(watch.caseSizeMm),
    caseMaterial: watch.caseMaterial,
    strapMaterial: watch.strapMaterial,
    crystalType: watch.crystalType,
    dialColor: watch.dialColor,
    waterResistanceM: watch.waterResistanceM,
    gender: watch.gender,
    mrpPaise: watch.mrpPaise,
    sellingPricePaise: watch.sellingPricePaise,
    stockQty: watch.stockQty,
    isActive: watch.isActive,
    isFeatured: watch.isFeatured,
    updatedAt: watch.updatedAt.toISOString(),
    images: watch.images.map((img) => ({
      id: img.id,
      url: img.url,
      altText: img.altText,
      sortOrder: img.sortOrder,
      isPrimary: img.isPrimary,
    })),
  };
}

function serializeAdminOrder(order: RawAdminOrder): AdminOrderDto {
  const parsedAddr = shippingAddressSnapshotSchema.safeParse(order.shippingAddressSnapshot);
  const shippingAddress: ShippingAddressSnapshot = parsedAddr.success
    ? parsedAddr.data
    : {
        fullName: order.user.name,
        line1: "Address unavailable",
        city: "",
        state: "",
        postalCode: "",
        countryCode: "IN",
      };

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus as OrderStatusKey,
    paymentMethod: order.paymentMethod as PaymentMethodKey,
    paymentStatus: order.paymentStatus as PaymentStatusKey,
    currency: order.currency,
    subtotalPaise: order.subtotalPaise,
    shippingPaise: order.shippingPaise,
    taxPaise: order.taxPaise,
    totalPaise: order.totalPaise,
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId: order.razorpayPaymentId,
    razorpayRefundId: order.razorpayRefundId,
    refundedAmountPaise: order.refundedAmountPaise,
    refundedAt: order.refundedAt?.toISOString() ?? null,
    stockDecrementedAt: order.stockDecrementedAt?.toISOString() ?? null,
    stockRestoredAt: order.stockRestoredAt?.toISOString() ?? null,
    trackingNumber: order.trackingNumber,
    courierName: order.courierName,
    notes: order.notes,
    shippingAddress,
    customer: order.user,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      watchId: item.watchId,
      watchSlug: item.watch.slug,
      watchBrand: item.watch.brand,
      watchTitleSnapshot: item.watchTitleSnapshot,
      skuSnapshot: item.skuSnapshot,
      unitPricePaise: item.unitPricePaise,
      quantity: item.quantity,
      lineTotalPaise: item.unitPricePaise * item.quantity,
      thumbnailUrl: item.watch.images[0]?.url ?? "/images/watch-placeholder.svg",
    })),
    paymentEvents: order.paymentEvents.map((ev) => ({
      id: ev.id,
      source: ev.source,
      eventType: ev.eventType,
      providerEventId: ev.providerEventId,
      previousPaymentStatus: ev.previousPaymentStatus as PaymentStatusKey | null,
      newPaymentStatus: ev.newPaymentStatus as PaymentStatusKey | null,
      amountPaise: ev.amountPaise,
      payload:
        ev.payload && typeof ev.payload === "object" && !Array.isArray(ev.payload)
          ? (ev.payload as Record<string, unknown>)
          : {},
      createdAt: ev.createdAt.toISOString(),
    })),
  };
}

export async function getAdminOverview() {
  const metrics = await adminGetDashboardMetrics();
  return {
    ...metrics,
    recentOrders: metrics.recentOrders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.user.name,
      customerEmail: o.user.email,
      itemCount: o._count.items,
      orderStatus: o.orderStatus as OrderStatusKey,
      paymentMethod: o.paymentMethod as PaymentMethodKey,
      paymentStatus: o.paymentStatus as PaymentStatusKey,
      totalPaise: o.totalPaise,
      createdAt: o.createdAt.toISOString(),
    })),
  };
}

export async function listWatchesForAdmin(query: {
  q?: string;
  brand?: string;
  status: "all" | "active" | "archived";
  page: number;
  pageSize: number;
}) {
  const result = await adminListWatches(query);
  return {
    items: result.items.map(serializeAdminWatch),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: Math.max(1, Math.ceil(result.total / result.pageSize)),
    brands: result.brands,
  };
}

export async function getWatchForAdmin(id: string): Promise<AdminWatchDto> {
  const watch = await adminFindWatchById(id);
  if (!watch) {
    throw new NotFoundError("Watch not found.");
  }
  return serializeAdminWatch(watch);
}

export async function createWatchForAdmin(
  input: AdminCreateWatchInput,
  actorUserId?: string,
): Promise<AdminWatchDto> {
  const created = await adminCreateWatch(input, actorUserId);
  return serializeAdminWatch(created);
}

export async function updateWatchForAdmin(
  id: string,
  input: AdminUpdateWatchInput,
  actorUserId?: string,
): Promise<AdminWatchDto> {
  const existing = await adminFindWatchById(id);
  if (!existing) {
    throw new NotFoundError("Watch not found.");
  }

  const effectiveMrp = input.mrpPaise ?? existing.mrpPaise;
  const effectiveSelling = input.sellingPricePaise ?? existing.sellingPricePaise;
  if (effectiveSelling > effectiveMrp) {
    throw new BadRequestError("Selling price cannot exceed MRP.");
  }

  const updated = await adminUpdateWatch(id, input, actorUserId);
  return serializeAdminWatch(updated);
}

export async function archiveWatchForAdmin(id: string): Promise<AdminWatchDto> {
  const existing = await adminFindWatchById(id);
  if (!existing) {
    throw new NotFoundError("Watch not found.");
  }
  const archived = await adminArchiveWatch(id);
  return serializeAdminWatch(archived);
}

export async function addWatchImageForAdmin(
  watchId: string,
  input: { url: string; altText: string; isPrimary: boolean },
) {
  const existing = await adminFindWatchById(watchId);
  if (!existing) {
    throw new NotFoundError("Watch not found.");
  }
  return adminAddWatchImage(watchId, input);
}

export async function updateWatchImageForAdmin(
  watchId: string,
  imageId: string,
  input: { altText?: string; isPrimary?: boolean; sortOrder?: number },
) {
  const updated = await adminUpdateWatchImage(watchId, imageId, input);
  if (!updated) {
    throw new NotFoundError("Watch image not found.");
  }
  return updated;
}

export async function deleteWatchImageForAdmin(watchId: string, imageId: string) {
  const deleted = await adminDeleteWatchImage(watchId, imageId);
  if (!deleted) {
    throw new NotFoundError("Watch image not found.");
  }
  return deleted;
}

export async function listOrdersForAdmin(query: AdminOrderListQuery) {
  const result = await adminListOrders(query);
  return {
    items: result.items.map(serializeAdminOrder),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: Math.max(1, Math.ceil(result.total / result.pageSize)),
  };
}

export async function getOrderForAdmin(id: string): Promise<AdminOrderDto> {
  const order = await adminFindOrderById(id);
  if (!order) {
    throw new NotFoundError("Order not found.");
  }
  return serializeAdminOrder(order);
}

export async function updateOrderStatusForAdmin(params: {
  orderId: string;
  adminUserId: string;
  input: AdminUpdateOrderStatusInput;
}): Promise<AdminOrderDto> {
  const existing = await adminFindOrderById(params.orderId);
  if (!existing) {
    throw new NotFoundError("Order not found.");
  }

  const fromStatus = existing.orderStatus as OrderStatusKey;
  if (!canTransitionOrderStatus(fromStatus, params.input.orderStatus)) {
    throw new ConflictError(
      `Cannot transition order status from ${fromStatus} to ${params.input.orderStatus}.`,
    );
  }

  if (params.input.orderStatus === "SHIPPED") {
    const courier = params.input.courierName ?? existing.courierName;
    const tracking = params.input.trackingNumber ?? existing.trackingNumber;
    if (!courier?.trim() || !tracking?.trim()) {
      throw new BadRequestError("Courier name and tracking number are required when shipping.");
    }
  }

  const updated = await adminUpdateOrderStatusTx({
    orderId: params.orderId,
    adminUserId: params.adminUserId,
    orderStatus: params.input.orderStatus,
    courierName: params.input.courierName,
    trackingNumber: params.input.trackingNumber,
    notes: params.input.notes,
  });
  if (!updated) {
    throw new NotFoundError("Order not found.");
  }
  return serializeAdminOrder(updated);
}

export async function markCodOrderPaidForAdmin(params: {
  orderId: string;
  adminUserId: string;
}): Promise<AdminOrderDto> {
  const existing = await adminFindOrderById(params.orderId);
  if (!existing) {
    throw new NotFoundError("Order not found.");
  }
  if (existing.paymentMethod !== "COD") {
    throw new BadRequestError("Only Cash on Delivery orders can be manually marked as paid.");
  }
  if (existing.orderStatus !== "DELIVERED") {
    throw new ConflictError("COD payment can only be marked PAID after the order is DELIVERED.");
  }
  if (existing.paymentStatus !== "UNPAID") {
    throw new ConflictError(`Order payment status is already ${existing.paymentStatus}.`);
  }

  const updated = await adminMarkCodPaidTx(params);
  if (!updated) {
    throw new NotFoundError("Order not found.");
  }
  return serializeAdminOrder(updated);
}

export async function issueRazorpayRefundForAdmin(params: {
  orderId: string;
  adminUserId: string;
  input: AdminRefundOrderInput;
}): Promise<AdminOrderDto> {
  const existing = await adminFindOrderById(params.orderId);
  if (!existing) {
    throw new NotFoundError("Order not found.");
  }
  if (existing.paymentMethod !== "ONLINE") {
    throw new BadRequestError("Razorpay refunds are available only for online paid orders.");
  }
  if (!existing.razorpayPaymentId) {
    throw new ConflictError("Order does not have a captured Razorpay payment ID.");
  }
  if (!canTransitionPaymentStatus(existing.paymentStatus as PaymentStatusKey, "REFUND_INITIATED")) {
    throw new ConflictError(`Cannot refund an order in ${existing.paymentStatus} status.`);
  }

  const refundAmountPaise = params.input.amountPaise ?? existing.totalPaise;
  if (refundAmountPaise <= 0 || refundAmountPaise > existing.totalPaise) {
    throw new BadRequestError(
      "Refund amount must be greater than zero and cannot exceed order total.",
    );
  }

  const razorpayClient = getRazorpayClient();
  let refundId: string;
  let isProcessed = false;
  try {
    const refund = await razorpayClient.payments.refund(existing.razorpayPaymentId, {
      amount: refundAmountPaise,
      notes: {
        orderNumber: existing.orderNumber,
        reason: params.input.reason,
        initiatedBy: params.adminUserId,
      },
    });
    refundId = refund.id;
    isProcessed = refund.status === "processed";
  } catch (error) {
    logger.error(
      { orderNumber: existing.orderNumber, err: error },
      "Razorpay refund initiation failed",
    );
    throw new ServiceUnavailableError(
      "Razorpay refund request failed. Please verify the payment state in your Razorpay dashboard.",
    );
  }

  const updated = await adminRecordRefundInitiatedTx({
    orderId: existing.id,
    adminUserId: params.adminUserId,
    refundId,
    amountPaise: refundAmountPaise,
    isProcessed,
    reason: params.input.reason,
  });
  if (!updated) {
    throw new NotFoundError("Order not found.");
  }
  return serializeAdminOrder(updated);
}
