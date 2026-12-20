import "server-only";
import { prisma } from "@/lib/db";

export async function findOrdersByUserId(userId: string) {
  return prisma.order.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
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
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          source: true,
          eventType: true,
          previousPaymentStatus: true,
          newPaymentStatus: true,
          amountPaise: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function findOrderByNumberForUser(orderNumber: string, userId: string) {
  return prisma.order.findFirst({
    where: {
      orderNumber: orderNumber.toUpperCase(),
      userId,
    },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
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
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          source: true,
          eventType: true,
          previousPaymentStatus: true,
          newPaymentStatus: true,
          amountPaise: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function findOrderByIdForUser(id: string, userId: string) {
  return prisma.order.findFirst({
    where: {
      id,
      userId,
    },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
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
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          source: true,
          eventType: true,
          previousPaymentStatus: true,
          newPaymentStatus: true,
          amountPaise: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function findOrderForTracking(orderNumber: string, email: string) {
  return prisma.order.findFirst({
    where: {
      orderNumber: orderNumber.toUpperCase(),
      user: {
        email: email.toLowerCase(),
      },
    },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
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
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          source: true,
          eventType: true,
          previousPaymentStatus: true,
          newPaymentStatus: true,
          amountPaise: true,
          createdAt: true,
        },
      },
    },
  });
}
