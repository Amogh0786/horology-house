import "server-only";
import type { MovementTypeKey, StrapMaterialKey, WatchGenderKey } from "@/lib/catalog";
import { NotFoundError } from "@/lib/errors";
import { getActiveReservedQtyByWatchIds } from "@/repositories/stock-reservation.repository";
import {
  findCatalogFacets,
  findFeaturedWatches,
  findRelatedWatches,
  findWatchBySlug,
  findWatches,
  searchWatches,
  type WatchWithImages,
} from "@/repositories/watch.repository";
import type { WatchListQuery } from "@/validators/watch.validator";

export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

export interface WatchImageDto {
  id: string;
  url: string;
  altText: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface WatchCardDto {
  id: string;
  slug: string;
  sku: string;
  referenceNumber: string;
  brand: string;
  name: string;
  movement: MovementTypeKey;
  caseSizeMm: number;
  strapMaterial: StrapMaterialKey;
  waterResistanceM: number;
  gender: WatchGenderKey;
  mrpPaise: number;
  sellingPricePaise: number;
  stockQty: number;
  stockStatus: StockStatus;
  isFeatured: boolean;
  primaryImage: WatchImageDto;
}

export interface WatchDetailDto extends WatchCardDto {
  description: string;
  caliber: string | null;
  powerReserveHours: number | null;
  caseMaterial: string | null;
  crystalType: string | null;
  dialColor: string | null;
  images: WatchImageDto[];
}

export interface FacetOption<T extends string = string> {
  value: T;
  count: number;
}

export interface WatchFacetsDto {
  brands: FacetOption[];
  movements: FacetOption<MovementTypeKey>[];
  straps: FacetOption<StrapMaterialKey>[];
  genders: FacetOption<WatchGenderKey>[];
  minPricePaise: number;
  maxPricePaise: number;
}

export interface WatchListResultDto {
  items: WatchCardDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface WatchSearchResultDto {
  watches: {
    id: string;
    slug: string;
    brand: string;
    name: string;
    referenceNumber: string;
    sellingPricePaise: number;
    thumbnailUrl: string;
    thumbnailAlt: string;
  }[];
  brands: {
    name: string;
    count: number;
  }[];
}

const FALLBACK_IMAGE: WatchImageDto = {
  id: "fallback",
  url: "/images/watch-placeholder.svg",
  altText: "Timepiece image",
  isPrimary: true,
  sortOrder: 0,
};

function computeStockStatus(stockQty: number): StockStatus {
  if (stockQty <= 0) {
    return "OUT_OF_STOCK";
  }
  if (stockQty <= 2) {
    return "LOW_STOCK";
  }
  return "IN_STOCK";
}

function serializeImage(image: WatchWithImages["images"][number]): WatchImageDto {
  return {
    id: image.id,
    url: image.url,
    altText: image.altText,
    isPrimary: image.isPrimary,
    sortOrder: image.sortOrder,
  };
}

export function serializeWatchCard(watch: WatchWithImages, reservedQty = 0): WatchCardDto {
  const firstImage = watch.images[0];
  const primaryImage = firstImage
    ? serializeImage(firstImage)
    : { ...FALLBACK_IMAGE, altText: `${watch.brand} ${watch.name} (${watch.referenceNumber})` };
  const availableQty = Math.max(0, watch.stockQty - reservedQty);

  return {
    id: watch.id,
    slug: watch.slug,
    sku: watch.sku,
    referenceNumber: watch.referenceNumber,
    brand: watch.brand,
    name: watch.name,
    movement: watch.movement as MovementTypeKey,
    caseSizeMm: Number(watch.caseSizeMm),
    strapMaterial: watch.strapMaterial as StrapMaterialKey,
    waterResistanceM: watch.waterResistanceM,
    gender: watch.gender as WatchGenderKey,
    mrpPaise: watch.mrpPaise,
    sellingPricePaise: watch.sellingPricePaise,
    stockQty: availableQty,
    stockStatus: computeStockStatus(availableQty),
    isFeatured: watch.isFeatured,
    primaryImage,
  };
}

export function serializeWatchDetail(watch: WatchWithImages, reservedQty = 0): WatchDetailDto {
  const card = serializeWatchCard(watch, reservedQty);
  const images = watch.images.length > 0 ? watch.images.map(serializeImage) : [card.primaryImage];

  return {
    ...card,
    description: watch.description,
    caliber: watch.caliber,
    powerReserveHours: watch.powerReserveHours,
    caseMaterial: watch.caseMaterial,
    crystalType: watch.crystalType,
    dialColor: watch.dialColor,
    images,
  };
}

export async function listWatches(query: WatchListQuery): Promise<WatchListResultDto> {
  const { items, total, page, pageSize } = await findWatches(query);
  const reservedMap = await getActiveReservedQtyByWatchIds(items.map((w) => w.id));
  return {
    items: items.map((w) => serializeWatchCard(w, reservedMap.get(w.id) ?? 0)),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getFeaturedWatches(limit = 8): Promise<WatchCardDto[]> {
  const watches = await findFeaturedWatches(limit);
  const reservedMap = await getActiveReservedQtyByWatchIds(watches.map((w) => w.id));
  return watches.map((w) => serializeWatchCard(w, reservedMap.get(w.id) ?? 0));
}

export async function getWatchDetailBySlug(slug: string): Promise<{
  watch: WatchDetailDto;
  related: WatchCardDto[];
}> {
  const watch = await findWatchBySlug(slug);
  if (!watch) {
    throw new NotFoundError("Watch not found.");
  }

  const related = await findRelatedWatches(watch.brand, watch.id, 4);
  const reservedMap = await getActiveReservedQtyByWatchIds([watch.id, ...related.map((w) => w.id)]);
  return {
    watch: serializeWatchDetail(watch, reservedMap.get(watch.id) ?? 0),
    related: related.map((w) => serializeWatchCard(w, reservedMap.get(w.id) ?? 0)),
  };
}

export async function getCatalogFacets(): Promise<WatchFacetsDto> {
  const raw = await findCatalogFacets();
  return {
    brands: raw.brands.map((b) => ({ value: b.brand, count: b._count._all })),
    movements: raw.movements.map((m) => ({
      value: m.movement as MovementTypeKey,
      count: m._count._all,
    })),
    straps: raw.straps.map((s) => ({
      value: s.strapMaterial as StrapMaterialKey,
      count: s._count._all,
    })),
    genders: raw.genders.map((g) => ({
      value: g.gender as WatchGenderKey,
      count: g._count._all,
    })),
    minPricePaise: raw.priceAgg._min.sellingPricePaise ?? 0,
    maxPricePaise: raw.priceAgg._max.sellingPricePaise ?? 0,
  };
}

export async function liveSearchWatches(term: string): Promise<WatchSearchResultDto> {
  const { watches, brandGroups } = await searchWatches(term, 6);
  return {
    watches: watches.map((watch) => {
      const card = serializeWatchCard(watch);
      return {
        id: card.id,
        slug: card.slug,
        brand: card.brand,
        name: card.name,
        referenceNumber: card.referenceNumber,
        sellingPricePaise: card.sellingPricePaise,
        thumbnailUrl: card.primaryImage.url,
        thumbnailAlt: card.primaryImage.altText,
      };
    }),
    brands: brandGroups.map((group) => ({
      name: group.brand,
      count: group._count._all,
    })),
  };
}
