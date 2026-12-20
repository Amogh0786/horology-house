import type { OrderStatusKey, PaymentStatusKey } from "@/lib/catalog";

/**
 * Separate order fulfillment and payment status machines (per AGENTS.md).
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatusKey, readonly OrderStatusKey[]> = {
  PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};

export const ALLOWED_PAYMENT_TRANSITIONS: Record<PaymentStatusKey, readonly PaymentStatusKey[]> = {
  UNPAID: ["PENDING", "PAID", "FAILED"],
  PENDING: ["PAID", "FAILED"],
  PAID: ["REFUND_INITIATED", "REFUNDED"],
  FAILED: ["PENDING", "PAID"],
  REFUND_INITIATED: ["REFUNDED"],
  REFUNDED: [],
};

export function canTransitionOrderStatus(from: OrderStatusKey, to: OrderStatusKey): boolean {
  if (from === to) {
    return true;
  }
  return ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}

export function canTransitionPaymentStatus(from: PaymentStatusKey, to: PaymentStatusKey): boolean {
  if (from === to) {
    return true;
  }
  return ALLOWED_PAYMENT_TRANSITIONS[from].includes(to);
}

export function getAllowedNextOrderStatuses(from: OrderStatusKey): readonly OrderStatusKey[] {
  return ALLOWED_ORDER_TRANSITIONS[from];
}
