import "server-only";
import type { StockMovementReasonKey } from "@/lib/catalog";
import { ConflictError, NotFoundError } from "@/lib/errors";
import {
  InventoryConcurrentUpdateError,
  InventoryInsufficientStockError,
  adminAdjustWatchStockTx,
  adminListInventory,
  adminListRecentStockMovements,
} from "@/repositories/admin-inventory.repository";
import { WatchReservedError } from "@/repositories/stock-reservation.repository";
import type { AdminAdjustStockInput, AdminInventoryListQuery } from "@/validators/admin.validator";

export interface AdminInventoryItemDto {
  id: string;
  slug: string;
  sku: string;
  referenceNumber: string;
  brand: string;
  name: string;
  mrpPaise: number;
  sellingPricePaise: number;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
  isActive: boolean;
  thumbnailUrl: string;
  updatedAt: string;
}

export interface AdminInventorySummaryDto {
  totalUnits: number;
  totalReservedUnits: number;
  totalSellingValuePaise: number;
  totalMrpValuePaise: number;
  lowStockCount: number;
  outOfStockCount: number;
  inStoreSold30d: number;
  onlineSold30d: number;
}

export interface AdminStockMovementDto {
  id: string;
  reason: StockMovementReasonKey;
  deltaQty: number;
  previousQty: number;
  newQty: number;
  note: string | null;
  createdAt: string;
  watch: {
    id: string;
    brand: string;
    name: string;
    sku: string;
  };
  order: {
    id: string;
    orderNumber: string;
  } | null;
  actorName: string;
}

type RawInventoryItem = Awaited<ReturnType<typeof adminListInventory>>["items"][number];
type RawStockMovement = Awaited<ReturnType<typeof adminListRecentStockMovements>>[number];

function serializeInventoryItem(item: RawInventoryItem): AdminInventoryItemDto {
  return {
    id: item.id,
    slug: item.slug,
    sku: item.sku,
    referenceNumber: item.referenceNumber,
    brand: item.brand,
    name: item.name,
    mrpPaise: item.mrpPaise,
    sellingPricePaise: item.sellingPricePaise,
    stockQty: item.stockQty,
    reservedQty: item.reservedQty,
    availableQty: item.availableQty,
    isActive: item.isActive,
    thumbnailUrl: item.images[0]?.url ?? "/images/watch-placeholder.svg",
    updatedAt: item.updatedAt.toISOString(),
  };
}

function serializeStockMovement(movement: RawStockMovement): AdminStockMovementDto {
  return {
    id: movement.id,
    reason: movement.reason as StockMovementReasonKey,
    deltaQty: movement.deltaQty,
    previousQty: movement.previousQty,
    newQty: movement.newQty,
    note: movement.note,
    createdAt: movement.createdAt.toISOString(),
    watch: movement.watch,
    order: movement.order,
    actorName: movement.actor ? movement.actor.name : "System",
  };
}

export async function getInventoryTrackerForAdmin(query: AdminInventoryListQuery): Promise<{
  items: AdminInventoryItemDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  brands: string[];
  summary: AdminInventorySummaryDto;
  movements: AdminStockMovementDto[];
}> {
  const [inventory, movements] = await Promise.all([
    adminListInventory(query),
    adminListRecentStockMovements(30),
  ]);

  return {
    items: inventory.items.map(serializeInventoryItem),
    total: inventory.total,
    page: inventory.page,
    pageSize: inventory.pageSize,
    totalPages: Math.max(1, Math.ceil(inventory.total / inventory.pageSize)),
    brands: inventory.brands,
    summary: inventory.summary,
    movements: movements.map(serializeStockMovement),
  };
}

export async function adjustWatchStockForAdmin(params: {
  watchId: string;
  adminUserId: string;
  input: AdminAdjustStockInput;
}): Promise<{
  watch: AdminInventoryItemDto;
  movement: AdminStockMovementDto | null;
}> {
  try {
    const result = await adminAdjustWatchStockTx(params);
    if (!result) {
      throw new NotFoundError("Watch not found.");
    }
    return {
      watch: serializeInventoryItem(result.watch),
      movement: result.movement ? serializeStockMovement(result.movement) : null,
    };
  } catch (error) {
    if (error instanceof WatchReservedError) {
      throw new ConflictError(
        `Cannot record in-store sale for ${error.sku}: ${error.reservedQty} unit(s) currently reserved in an active online checkout.`,
      );
    }
    if (error instanceof InventoryInsufficientStockError) {
      throw new ConflictError(
        `Cannot deduct more than available stock for ${error.sku} (${error.availableQty} left).`,
      );
    }
    if (error instanceof InventoryConcurrentUpdateError) {
      throw new ConflictError(error.message);
    }
    throw error;
  }
}
