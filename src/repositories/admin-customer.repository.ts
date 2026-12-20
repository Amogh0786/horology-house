import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { AdminCustomerListQuery } from "@/validators/admin.validator";

// Explicit safe projections ensure passwordHash and mfaSecretEncrypted are NEVER queried or leaked.
const customerListSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  mfaEnabled: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      orders: true,
      addresses: true,
    },
  },
} satisfies Prisma.UserSelect;

const customerDetailSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  mfaEnabled: true,
  createdAt: true,
  updatedAt: true,
  addresses: {
    orderBy: [{ isDefault: "desc" as const }, { createdAt: "desc" as const }],
    select: {
      id: true,
      label: true,
      fullName: true,
      phone: true,
      line1: true,
      line2: true,
      landmark: true,
      city: true,
      state: true,
      postalCode: true,
      countryCode: true,
      isDefault: true,
      createdAt: true,
    },
  },
  orders: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      orderNumber: true,
      orderStatus: true,
      paymentMethod: true,
      paymentStatus: true,
      totalPaise: true,
      trackingNumber: true,
      courierName: true,
      createdAt: true,
      _count: {
        select: {
          items: true,
        },
      },
    },
  },
} satisfies Prisma.UserSelect;

export async function adminListCustomers(query: AdminCustomerListQuery) {
  const and: Prisma.UserWhereInput[] = [];
  if (query.role !== "all") {
    and.push({ role: query.role });
  }
  if (query.status === "active") {
    and.push({ isActive: true });
  } else if (query.status === "inactive") {
    and.push({ isActive: false });
  }
  if (query.q) {
    and.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { email: { contains: query.q, mode: "insensitive" } },
        { phone: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.UserWhereInput = and.length > 0 ? { AND: and } : {};
  const skip = (query.page - 1) * query.pageSize;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: customerListSelect,
      orderBy: { createdAt: "desc" },
      skip,
      take: query.pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  const userIds = users.map((u) => u.id);
  const spendRows =
    userIds.length > 0
      ? await prisma.order.groupBy({
          by: ["userId"],
          where: {
            userId: { in: userIds },
            paymentStatus: "PAID",
          },
          _sum: { totalPaise: true },
        })
      : [];

  const spendMap = new Map(spendRows.map((row) => [row.userId, row._sum.totalPaise ?? 0]));

  return {
    users: users.map((user) => ({
      ...user,
      lifetimePaidPaise: spendMap.get(user.id) ?? 0,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function adminFindCustomerById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: customerDetailSelect,
  });
}
