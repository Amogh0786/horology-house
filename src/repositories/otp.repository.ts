import "server-only";
import { prisma } from "@/lib/db";

export async function invalidateActiveCodOtps(userId: string, phone: string) {
  return prisma.otpVerification.updateMany({
    where: {
      userId,
      phone,
      purpose: "COD_CONFIRMATION",
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: {
      expiresAt: new Date(),
    },
  });
}

export async function createCodOtpRecord(params: {
  userId: string;
  phone: string;
  otpHash: string;
  expiresAt: Date;
  maxAttempts?: number;
}) {
  return prisma.otpVerification.create({
    data: {
      userId: params.userId,
      phone: params.phone,
      purpose: "COD_CONFIRMATION",
      otpHash: params.otpHash,
      expiresAt: params.expiresAt,
      attemptCount: 0,
      maxAttempts: params.maxAttempts ?? 3,
    },
  });
}

export async function findLatestActiveCodOtp(userId: string, phone: string) {
  return prisma.otpVerification.findFirst({
    where: {
      userId,
      phone,
      purpose: "COD_CONFIRMATION",
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function tryIncrementOtpAttempt(otpId: string): Promise<boolean> {
  const result = await prisma.$transaction(async (tx) => {
    const row = await tx.otpVerification.findUnique({
      where: { id: otpId },
      select: {
        id: true,
        attemptCount: true,
        maxAttempts: true,
        consumedAt: true,
        expiresAt: true,
      },
    });
    if (
      !row ||
      row.consumedAt !== null ||
      row.expiresAt <= new Date() ||
      row.attemptCount >= row.maxAttempts
    ) {
      return false;
    }

    const updated = await tx.otpVerification.updateMany({
      where: {
        id: otpId,
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attemptCount: { lt: row.maxAttempts },
      },
      data: {
        attemptCount: { increment: 1 },
      },
    });
    return updated.count === 1;
  });

  return result;
}

export async function markOtpConsumed(otpId: string) {
  return prisma.otpVerification.updateMany({
    where: {
      id: otpId,
      consumedAt: null,
    },
    data: {
      consumedAt: new Date(),
    },
  });
}
