import "server-only";
import { prisma } from "@/lib/db";

export async function listUserAddresses(userId: string) {
  return prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });
}

export async function findUserAddressById(userId: string, addressId: string) {
  return prisma.address.findFirst({
    where: { id: addressId, userId },
  });
}

export async function createUserAddress(
  userId: string,
  data: {
    label?: string;
    fullName: string;
    phone: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
    isDefault?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        userId,
        label: data.label ?? null,
        fullName: data.fullName,
        phone: data.phone,
        line1: data.line1,
        line2: data.line2 ?? null,
        landmark: data.landmark ?? null,
        city: data.city,
        state: data.state,
        postalCode: data.postalCode,
        countryCode: "IN",
        isDefault: Boolean(data.isDefault),
      },
    });
  });
}
