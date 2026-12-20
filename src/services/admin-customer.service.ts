import "server-only";
import type { OrderStatusKey, PaymentMethodKey, PaymentStatusKey } from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import {
  adminFindCustomerById,
  adminListCustomers,
} from "@/repositories/admin-customer.repository";
import type { AdminCustomerListQuery } from "@/validators/admin.validator";

export interface AdminCustomerSummaryDto {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
  isActive: boolean;
  mfaEnabled: boolean;
  addressCount: number;
  orderCount: number;
  lifetimePaidPaise: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCustomerDetailDto {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
  isActive: boolean;
  mfaEnabled: boolean;
  createdAt: string;
  updatedAt: string;
  totalOrders: number;
  paidOrdersCount: number;
  lifetimePaidPaise: number;
  addresses: {
    id: string;
    label: string | null;
    fullName: string;
    phone: string;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    postalCode: string;
    countryCode: string;
    isDefault: boolean;
    createdAt: string;
  }[];
  orders: {
    id: string;
    orderNumber: string;
    orderStatus: OrderStatusKey;
    paymentMethod: PaymentMethodKey;
    paymentStatus: PaymentStatusKey;
    totalPaise: number;
    itemCount: number;
    trackingNumber: string | null;
    courierName: string | null;
    createdAt: string;
  }[];
}

export async function listCustomersForAdmin(query: AdminCustomerListQuery): Promise<{
  items: AdminCustomerSummaryDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const result = await adminListCustomers(query);
  return {
    items: result.users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      mfaEnabled: user.mfaEnabled,
      addressCount: user._count.addresses,
      orderCount: user._count.orders,
      lifetimePaidPaise: user.lifetimePaidPaise,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    })),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: Math.max(1, Math.ceil(result.total / result.pageSize)),
  };
}

export async function getCustomerForAdmin(id: string): Promise<AdminCustomerDetailDto> {
  const user = await adminFindCustomerById(id);
  if (!user) {
    throw new NotFoundError("Customer account not found.");
  }

  let paidOrdersCount = 0;
  let lifetimePaidPaise = 0;
  for (const order of user.orders) {
    if (order.paymentStatus === "PAID") {
      paidOrdersCount += 1;
      lifetimePaidPaise += order.totalPaise;
    }
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    mfaEnabled: user.mfaEnabled,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    totalOrders: user.orders.length,
    paidOrdersCount,
    lifetimePaidPaise,
    addresses: user.addresses.map((addr) => ({
      id: addr.id,
      label: addr.label,
      fullName: addr.fullName,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2,
      landmark: addr.landmark,
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      countryCode: addr.countryCode,
      isDefault: addr.isDefault,
      createdAt: addr.createdAt.toISOString(),
    })),
    orders: user.orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus as OrderStatusKey,
      paymentMethod: order.paymentMethod as PaymentMethodKey,
      paymentStatus: order.paymentStatus as PaymentStatusKey,
      totalPaise: order.totalPaise,
      itemCount: order._count.items,
      trackingNumber: order.trackingNumber,
      courierName: order.courierName,
      createdAt: order.createdAt.toISOString(),
    })),
  };
}
