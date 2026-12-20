import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { CASE_SIZE_BUCKETS, WATCH_CATEGORY_BY_SLUG } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import type { WatchListQuery } from "@/validators/watch.validator";

const watchInclude = {
  images: {
    orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }],
  },
} satisfies Prisma.WatchInclude;

export type WatchWithImages = Prisma.WatchGetPayload<{
  include: typeof watchInclude;
}>;

function buildWatchWhere(query: WatchListQuery): Prisma.WatchWhereInput {
  const andConditions: Prisma.WatchWhereInput[] = [{ isActive: true }];

  if (query.brand && query.brand.length > 0) {
    andConditions.push({ brand: { in: query.brand } });
  }

  if (query.movement && query.movement.length > 0) {
    andConditions.push({ movement: { in: query.movement } });
  }

  if (query.strap && query.strap.length > 0) {
    andConditions.push({ strapMaterial: { in: query.strap } });
  }

  if (query.gender && query.gender.length > 0) {
    andConditions.push({ gender: { in: query.gender } });
  }

  if (query.category) {
    const categoryMeta = WATCH_CATEGORY_BY_SLUG[query.category];
    andConditions.push({ slug: { in: [...categoryMeta.watchSlugs] } });
  }

  if (query.caseSize) {
    const bucket = CASE_SIZE_BUCKETS.find((b) => b.value === query.caseSize);
    if (bucket) {
      andConditions.push({
        caseSizeMm: {
          ...(bucket.min !== undefined ? { gte: bucket.min } : {}),
          ...(bucket.max !== undefined ? { lte: bucket.max } : {}),
        },
      });
    }
  } else if (query.caseSizeMin !== undefined || query.caseSizeMax !== undefined) {
    andConditions.push({
      caseSizeMm: {
        ...(query.caseSizeMin !== undefined ? { gte: query.caseSizeMin } : {}),
        ...(query.caseSizeMax !== undefined ? { lte: query.caseSizeMax } : {}),
      },
    });
  }

  if (query.priceMin !== undefined || query.priceMax !== undefined) {
    andConditions.push({
      sellingPricePaise: {
        ...(query.priceMin !== undefined ? { gte: query.priceMin } : {}),
        ...(query.priceMax !== undefined ? { lte: query.priceMax } : {}),
      },
    });
  }

  if (query.q) {
    const term = query.q;
    andConditions.push({
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { brand: { contains: term, mode: "insensitive" } },
        { referenceNumber: { contains: term, mode: "insensitive" } },
        { sku: { contains: term, mode: "insensitive" } },
        { dialColor: { contains: term, mode: "insensitive" } },
      ],
    });
  }

  return { AND: andConditions };
}

function buildWatchOrderBy(sort: WatchListQuery["sort"]): Prisma.WatchOrderByWithRelationInput[] {
  switch (sort) {
    case "price_asc":
      return [{ sellingPricePaise: "asc" }, { brand: "asc" }];
    case "price_desc":
      return [{ sellingPricePaise: "desc" }, { brand: "asc" }];
    case "newest":
      return [{ createdAt: "desc" }, { brand: "asc" }];
    case "featured":
    default:
      return [{ isFeatured: "desc" }, { stockQty: "desc" }, { brand: "asc" }, { name: "asc" }];
  }
}

export async function findWatches(query: WatchListQuery): Promise<{
  items: WatchWithImages[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const where = buildWatchWhere(query);
  const orderBy = buildWatchOrderBy(query.sort);
  const skip = (query.page - 1) * query.pageSize;

  const [items, total] = await Promise.all([
    prisma.watch.findMany({
      where,
      include: watchInclude,
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.watch.count({ where }),
  ]);

  return { items, total, page: query.page, pageSize: query.pageSize };
}

export async function findFeaturedWatches(limit = 8): Promise<WatchWithImages[]> {
  return prisma.watch.findMany({
    where: { isActive: true, isFeatured: true, stockQty: { gt: 0 } },
    include: watchInclude,
    orderBy: [{ sellingPricePaise: "asc" }, { brand: "asc" }],
    take: limit,
  });
}

export async function findWatchBySlug(slug: string): Promise<WatchWithImages | null> {
  return prisma.watch.findFirst({
    where: { slug, isActive: true },
    include: watchInclude,
  });
}

export async function findWatchesByIds(ids: string[]): Promise<WatchWithImages[]> {
  if (ids.length === 0) {
    return [];
  }

  return prisma.watch.findMany({
    where: { id: { in: ids } },
    include: watchInclude,
  });
}

export async function findWatchById(id: string): Promise<WatchWithImages | null> {
  return prisma.watch.findFirst({
    where: { id, isActive: true },
    include: watchInclude,
  });
}

export async function findRelatedWatches(
  brand: string,
  excludeId: string,
  limit = 4,
): Promise<WatchWithImages[]> {
  const sameBrand = await prisma.watch.findMany({
    where: { isActive: true, id: { not: excludeId }, brand },
    include: watchInclude,
    take: limit,
    orderBy: [{ isFeatured: "desc" }, { sellingPricePaise: "asc" }],
  });

  if (sameBrand.length >= limit) {
    return sameBrand;
  }

  const extra = await prisma.watch.findMany({
    where: {
      isActive: true,
      id: { notIn: [excludeId, ...sameBrand.map((w) => w.id)] },
      isFeatured: true,
    },
    include: watchInclude,
    take: limit - sameBrand.length,
    orderBy: { sellingPricePaise: "asc" },
  });

  return [...sameBrand, ...extra];
}

export async function searchWatches(
  term: string,
  limit = 6,
): Promise<{
  watches: WatchWithImages[];
  brandGroups: { brand: string; _count: { _all: number } }[];
}> {
  const [watches, brandGroups] = await Promise.all([
    prisma.watch.findMany({
      where: {
        isActive: true,
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { brand: { contains: term, mode: "insensitive" } },
          { referenceNumber: { contains: term, mode: "insensitive" } },
          { sku: { contains: term, mode: "insensitive" } },
        ],
      },
      include: watchInclude,
      orderBy: [{ isFeatured: "desc" }, { brand: "asc" }],
      take: limit,
    }),
    prisma.watch.groupBy({
      by: ["brand"],
      where: {
        isActive: true,
        brand: { contains: term, mode: "insensitive" },
      },
      _count: { _all: true },
      orderBy: { brand: "asc" },
      take: 4,
    }),
  ]);

  return { watches, brandGroups };
}

export async function findCatalogFacets() {
  const [brands, movements, straps, genders, priceAgg] = await Promise.all([
    prisma.watch.groupBy({
      by: ["brand"],
      where: { isActive: true },
      _count: { _all: true },
      orderBy: { brand: "asc" },
    }),
    prisma.watch.groupBy({
      by: ["movement"],
      where: { isActive: true },
      _count: { _all: true },
      orderBy: { movement: "asc" },
    }),
    prisma.watch.groupBy({
      by: ["strapMaterial"],
      where: { isActive: true },
      _count: { _all: true },
      orderBy: { strapMaterial: "asc" },
    }),
    prisma.watch.groupBy({
      by: ["gender"],
      where: { isActive: true },
      _count: { _all: true },
      orderBy: { gender: "asc" },
    }),
    prisma.watch.aggregate({
      where: { isActive: true },
      _min: { sellingPricePaise: true },
      _max: { sellingPricePaise: true },
    }),
  ]);

  return { brands, movements, straps, genders, priceAgg };
}
