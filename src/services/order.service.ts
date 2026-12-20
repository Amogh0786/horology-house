import "server-only";
import type { OrderStatusKey, PaymentMethodKey, PaymentStatusKey } from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import {
  findOrderByIdForUser,
  findOrderByNumberForUser,
  findOrderForTracking,
  findOrdersByUserId,
} from "@/repositories/order.repository";
import {
  shippingAddressSnapshotSchema,
  type ShippingAddressSnapshot,
} from "@/validators/order.validator";

export interface OrderItemDto {
  id: string;
  watchId: string;
  watchSlug: string;
  watchBrand: string;
  referenceNumber: string;
  watchTitleSnapshot: string;
  skuSnapshot: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  thumbnailUrl: string;
  thumbnailAlt: string;
}

export interface PaymentEventDto {
  id: string;
  source: string;
  eventType: string;
  previousPaymentStatus: PaymentStatusKey | null;
  newPaymentStatus: PaymentStatusKey | null;
  amountPaise: number | null;
  createdAt: string;
}

export interface OrderDto {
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
  trackingNumber: string | null;
  courierName: string | null;
  shippingAddress: ShippingAddressSnapshot;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDto[];
  paymentEvents: PaymentEventDto[];
}

type RawOrder = NonNullable<Awaited<ReturnType<typeof findOrderByNumberForUser>>>;

function parseAddressSnapshot(raw: unknown): ShippingAddressSnapshot {
  const parsed = shippingAddressSnapshotSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }
  return {
    fullName: "Recipient",
    line1: "Address unavailable",
    city: "",
    state: "",
    postalCode: "",
    countryCode: "IN",
  };
}

function serializeOrder(order: RawOrder, options?: { maskPii?: boolean }): OrderDto {
  const parsedAddress = parseAddressSnapshot(order.shippingAddressSnapshot);
  const shippingAddress: ShippingAddressSnapshot = options?.maskPii
    ? {
        fullName: parsedAddress.fullName,
        line1: "Confirmed delivery address",
        city: parsedAddress.city,
        state: parsedAddress.state,
        postalCode: parsedAddress.postalCode,
        countryCode: parsedAddress.countryCode,
      }
    : parsedAddress;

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
    razorpayOrderId: options?.maskPii ? null : order.razorpayOrderId,
    razorpayPaymentId: options?.maskPii ? null : order.razorpayPaymentId,
    trackingNumber: order.trackingNumber,
    courierName: order.courierName,
    shippingAddress,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((item) => {
      const primary = item.watch.images[0];
      return {
        id: item.id,
        watchId: item.watchId,
        watchSlug: item.watch.slug,
        watchBrand: item.watch.brand,
        referenceNumber: item.watch.referenceNumber,
        watchTitleSnapshot: item.watchTitleSnapshot,
        skuSnapshot: item.skuSnapshot,
        unitPricePaise: item.unitPricePaise,
        quantity: item.quantity,
        lineTotalPaise: item.unitPricePaise * item.quantity,
        thumbnailUrl: primary?.url ?? "/images/watch-placeholder.svg",
        thumbnailAlt: primary?.altText ?? item.watchTitleSnapshot,
      };
    }),
    paymentEvents: options?.maskPii
      ? []
      : order.paymentEvents.map((event) => ({
          id: event.id,
          source: event.source,
          eventType: event.eventType,
          previousPaymentStatus: event.previousPaymentStatus as PaymentStatusKey | null,
          newPaymentStatus: event.newPaymentStatus as PaymentStatusKey | null,
          amountPaise: event.amountPaise,
          createdAt: event.createdAt.toISOString(),
        })),
  };
}

export async function listCustomerOrders(userId: string): Promise<OrderDto[]> {
  const orders = await findOrdersByUserId(userId);
  return orders.map((order) => serializeOrder(order));
}

export async function getCustomerOrderByNumber(
  orderNumber: string,
  userId: string,
): Promise<OrderDto> {
  const order = await findOrderByNumberForUser(orderNumber, userId);
  if (!order) {
    throw new NotFoundError("Order not found.");
  }
  return serializeOrder(order);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getCustomerOrderByIdOrNumber(
  idOrNumber: string,
  userId: string,
): Promise<OrderDto> {
  const order = UUID_REGEX.test(idOrNumber)
    ? await findOrderByIdForUser(idOrNumber, userId)
    : await findOrderByNumberForUser(idOrNumber, userId);

  if (!order) {
    // Generic 404 prevents cross-user order ID enumeration.
    throw new NotFoundError("Order not found.");
  }
  return serializeOrder(order);
}

export async function lookupOrderForTracking(
  orderNumber: string,
  email: string,
): Promise<OrderDto> {
  const order = await findOrderForTracking(orderNumber, email);
  if (!order) {
    // Generic message prevents order number / email enumeration.
    throw new NotFoundError("No matching order found for the supplied order number and email.");
  }
  return serializeOrder(order, { maskPii: true });
}
