import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { AdminCreateWatchInput, AdminUpdateWatchInput } from "@/validators/admin.validator";

const watchInclude = {
  images: {
    orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }],
  },
} satisfies Prisma.WatchInclude;

export async function adminListWatches(query: {
  q?: string;
  brand?: string;
  status: "all" | "active" | "archived";
  page: number;
  pageSize: number;
}) {
  const and: Prisma.WatchWhereInput[] = [];
  if (query.status === "active") {
    and.push({ isActive: true });
  } else if (query.status === "archived") {
    and.push({ isActive: false });
  }
  if (query.brand) {
    and.push({ brand: query.brand });
  }
  if (query.q) {
    and.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { brand: { contains: query.q, mode: "insensitive" } },
        { sku: { contains: query.q, mode: "insensitive" } },
        { referenceNumber: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.WatchWhereInput = and.length > 0 ? { AND: and } : {};
  const skip = (query.page - 1) * query.pageSize;

  const [items, total, brandGroups] = await Promise.all([
    prisma.watch.findMany({
      where,
      include: watchInclude,
      orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
      skip,
      take: query.pageSize,
    }),
    prisma.watch.count({ where }),
    prisma.watch.groupBy({
      by: ["brand"],
      _count: { _all: true },
      orderBy: { brand: "asc" },
    }),
  ]);

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    brands: brandGroups.map((g) => g.brand),
  };
}

export async function adminFindWatchById(id: string) {
  return prisma.watch.findUnique({
    where: { id },
    include: watchInclude,
  });
}

export async function adminCreateWatch(input: AdminCreateWatchInput, actorUserId?: string) {
  const { initialImageUrl, initialImageAlt, caseSizeMm, ...rest } = input;
  return prisma.$transaction(async (tx) => {
    const created = await tx.watch.create({
      data: {
        ...rest,
        caseSizeMm: caseSizeMm.toFixed(1),
        ...(initialImageUrl
          ? {
              images: {
                create: {
                  url: initialImageUrl,
                  altText: initialImageAlt ?? `${rest.brand} ${rest.name}`,
                  sortOrder: 0,
                  isPrimary: true,
                },
              },
            }
          : {}),
      },
      include: watchInclude,
    });

    if (created.stockQty > 0) {
      await tx.stockMovement.create({
        data: {
          watchId: created.id,
          actorUserId: actorUserId ?? null,
          reason: "INITIAL_CATALOG",
          deltaQty: created.stockQty,
          previousQty: 0,
          newQty: created.stockQty,
          note: "Initial stock on catalog creation",
        },
      });
    }

    return created;
  });
}

export async function adminUpdateWatch(
  id: string,
  input: AdminUpdateWatchInput,
  actorUserId?: string,
) {
  const { caseSizeMm, ...rest } = input;
  return prisma.$transaction(async (tx) => {
    const previous =
      input.stockQty !== undefined
        ? await tx.watch.findUnique({ where: { id }, select: { stockQty: true } })
        : null;

    const updated = await tx.watch.update({
      where: { id },
      data: {
        ...rest,
        ...(caseSizeMm !== undefined ? { caseSizeMm: caseSizeMm.toFixed(1) } : {}),
      },
      include: watchInclude,
    });

    if (previous && previous.stockQty !== updated.stockQty) {
      await tx.stockMovement.create({
        data: {
          watchId: updated.id,
          actorUserId: actorUserId ?? null,
          reason: "MANUAL_ADJUSTMENT",
          deltaQty: updated.stockQty - previous.stockQty,
          previousQty: previous.stockQty,
          newQty: updated.stockQty,
          note: "Updated via Catalog Manager",
        },
      });
    }

    return updated;
  });
}

export async function adminArchiveWatch(id: string) {
  return prisma.watch.update({
    where: { id },
    data: { isActive: false },
    include: watchInclude,
  });
}

export async function adminAddWatchImage(
  watchId: string,
  data: { url: string; altText: string; isPrimary: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const agg = await tx.watchImage.aggregate({
      where: { watchId },
      _max: { sortOrder: true },
    });
    const nextSort = (agg._max.sortOrder ?? -1) + 1;

    if (data.isPrimary) {
      await tx.watchImage.updateMany({
        where: { watchId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const created = await tx.watchImage.create({
      data: {
        watchId,
        url: data.url,
        altText: data.altText,
        sortOrder: nextSort,
        isPrimary: data.isPrimary || nextSort === 0,
      },
    });
    return created;
  });
}

export async function adminUpdateWatchImage(
  watchId: string,
  imageId: string,
  data: { altText?: string; isPrimary?: boolean; sortOrder?: number },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.watchImage.findFirst({
      where: { id: imageId, watchId },
    });
    if (!existing) {
      return null;
    }

    if (data.isPrimary) {
      await tx.watchImage.updateMany({
        where: { watchId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    return tx.watchImage.update({
      where: { id: imageId },
      data: {
        ...(data.altText !== undefined ? { altText: data.altText } : {}),
        ...(data.isPrimary !== undefined ? { isPrimary: data.isPrimary } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });
  });
}

export async function adminDeleteWatchImage(watchId: string, imageId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.watchImage.findFirst({
      where: { id: imageId, watchId },
    });
    if (!existing) {
      return null;
    }

    await tx.watchImage.delete({ where: { id: imageId } });

    if (existing.isPrimary) {
      const replacement = await tx.watchImage.findFirst({
        where: { watchId },
        orderBy: { sortOrder: "asc" },
      });
      if (replacement) {
        await tx.watchImage.update({
          where: { id: replacement.id },
          data: { isPrimary: true },
        });
      }
    }

    return existing;
  });
}
