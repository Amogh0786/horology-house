import "server-only";
import { prisma } from "@/lib/db";

export async function findUserCartWithItems(userId: string) {
  return prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          watch: {
            include: {
              images: {
                orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
              },
            },
          },
        },
      },
    },
  });
}

export async function ensureUserCart(userId: string) {
  return prisma.cart.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export async function findUserCartItemByWatch(cartId: string, watchId: string) {
  return prisma.cartItem.findUnique({
    where: {
      cartId_watchId: { cartId, watchId },
    },
  });
}

export async function findUserCartItemById(cartId: string, itemId: string) {
  return prisma.cartItem.findFirst({
    where: { id: itemId, cartId },
    include: {
      watch: true,
    },
  });
}

export async function upsertUserCartItem(cartId: string, watchId: string, quantity: number) {
  return prisma.cartItem.upsert({
    where: {
      cartId_watchId: { cartId, watchId },
    },
    update: { quantity },
    create: { cartId, watchId, quantity },
  });
}

export async function updateUserCartItemQuantity(itemId: string, quantity: number) {
  return prisma.cartItem.update({
    where: { id: itemId },
    data: { quantity },
  });
}

export async function deleteUserCartItem(itemId: string) {
  return prisma.cartItem.delete({
    where: { id: itemId },
  });
}
