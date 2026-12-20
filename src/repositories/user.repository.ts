import "server-only";
import { prisma } from "@/lib/db";

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
  });
}

export async function findUserPublicById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      role: true,
      mfaEnabled: true,
      isActive: true,
    },
  });
}

export async function findUserAuthStateById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      mfaEnabled: true,
      mfaSecretEncrypted: true,
      isActive: true,
    },
  });
}

export async function createCustomerUser(data: {
  name: string;
  email: string;
  passwordHash: string;
  phone?: string;
}) {
  return prisma.user.create({
    data: {
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash,
      phone: data.phone ?? null,
      role: "CUSTOMER",
      mfaEnabled: false,
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      mfaEnabled: true,
    },
  });
}

export async function enableUserMfa(userId: string, mfaSecretEncrypted: string) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      mfaEnabled: true,
      mfaSecretEncrypted,
    },
    select: {
      id: true,
      mfaEnabled: true,
    },
  });
}
