import "server-only";
import { calculateGstInclusiveBreakdown } from "@/lib/catalog";
import { ConflictError, NotFoundError } from "@/lib/errors";
import {
  clearGuestCartCookie,
  getSession,
  readGuestCartItems,
  writeGuestCartItems,
  type GuestCartItem,
} from "@/lib/session";
import {
  deleteUserCartItem,
  ensureUserCart,
  findUserCartItemById,
  findUserCartItemByWatch,
  findUserCartWithItems,
  updateUserCartItemQuantity,
  upsertUserCartItem,
} from "@/repositories/cart.repository";
import {
  findWatchById,
  findWatchesByIds,
  type WatchWithImages,
} from "@/repositories/watch.repository";

export interface CartItemDto {
  id: string;
  watchId: string;
  slug: string;
  brand: string;
  name: string;
  referenceNumber: string;
  sku: string;
  thumbnailUrl: string;
  thumbnailAlt: string;
  unitPricePaise: number;
  mrpPaise: number;
  quantity: number;
  lineTotalPaise: number;
  stockQty: number;
  maxAllowedQty: number;
}

export interface CartDto {
  items: CartItemDto[];
  itemCount: number;
  subtotalPaise: number;
  shippingPaise: number;
  taxIncludedPaise: number;
  totalPaise: number;
  isAuthenticated: boolean;
  warnings: string[];
}

const MAX_QTY_PER_ITEM = 5;

function buildCartDto(
  rows: { id: string; watch: WatchWithImages; quantity: number }[],
  isAuthenticated: boolean,
  initialWarnings: string[] = [],
): CartDto {
  const warnings = [...initialWarnings];
  const items: CartItemDto[] = [];
  let subtotalPaise = 0;
  let itemCount = 0;

  for (const row of rows) {
    const { watch } = row;
    if (!watch.isActive || watch.stockQty <= 0) {
      warnings.push(
        `${watch.brand} ${watch.name} is currently unavailable and excluded from the total.`,
      );
      continue;
    }

    const cappedQty = Math.min(row.quantity, watch.stockQty, MAX_QTY_PER_ITEM);
    if (cappedQty < row.quantity) {
      warnings.push(
        `Quantity for ${watch.brand} ${watch.name} was adjusted to ${cappedQty} based on live stock.`,
      );
    }

    // Authoritative price fetched straight from PostgreSQL.
    const unitPricePaise = watch.sellingPricePaise;
    const lineTotalPaise = unitPricePaise * cappedQty;
    const primaryImage = watch.images[0];

    items.push({
      id: row.id,
      watchId: watch.id,
      slug: watch.slug,
      brand: watch.brand,
      name: watch.name,
      referenceNumber: watch.referenceNumber,
      sku: watch.sku,
      thumbnailUrl: primaryImage?.url ?? "/images/watch-placeholder.svg",
      thumbnailAlt: primaryImage?.altText ?? `${watch.brand} ${watch.name}`,
      unitPricePaise,
      mrpPaise: watch.mrpPaise,
      quantity: cappedQty,
      lineTotalPaise,
      stockQty: watch.stockQty,
      maxAllowedQty: Math.min(watch.stockQty, MAX_QTY_PER_ITEM),
    });

    subtotalPaise += lineTotalPaise;
    itemCount += cappedQty;
  }

  // Complimentary insured courier delivery on all fine timepieces.
  const shippingPaise = 0;
  const gst = calculateGstInclusiveBreakdown(subtotalPaise);

  return {
    items,
    itemCount,
    subtotalPaise,
    shippingPaise,
    taxIncludedPaise: gst.taxPaise,
    totalPaise: subtotalPaise + shippingPaise,
    isAuthenticated,
    warnings,
  };
}

export async function getCart(): Promise<CartDto> {
  const session = await getSession();
  if (session) {
    const cart = await findUserCartWithItems(session.userId);
    const rows = (cart?.items ?? []).map((item) => ({
      id: item.id,
      watch: item.watch,
      quantity: item.quantity,
    }));
    return buildCartDto(rows, true);
  }

  const guestItems = await readGuestCartItems();
  if (guestItems.length === 0) {
    return buildCartDto([], false);
  }

  const watches = await findWatchesByIds(guestItems.map((i) => i.watchId));
  const watchMap = new Map(watches.map((w) => [w.id, w]));

  const rows: { id: string; watch: WatchWithImages; quantity: number }[] = [];
  for (const entry of guestItems) {
    const watch = watchMap.get(entry.watchId);
    if (watch) {
      rows.push({
        id: watch.id,
        watch,
        quantity: entry.quantity,
      });
    }
  }

  return buildCartDto(rows, false);
}

export async function addItemToCart(watchId: string, quantity: number): Promise<CartDto> {
  const watch = await findWatchById(watchId);
  if (!watch) {
    throw new NotFoundError("This timepiece is no longer available.");
  }
  if (watch.stockQty <= 0) {
    throw new ConflictError("This timepiece is currently out of stock.");
  }

  const maxAllowed = Math.min(watch.stockQty, MAX_QTY_PER_ITEM);
  const session = await getSession();

  if (session) {
    const cart = await ensureUserCart(session.userId);
    const existing = await findUserCartItemByWatch(cart.id, watchId);
    const nextQty = (existing?.quantity ?? 0) + quantity;
    if (nextQty > maxAllowed) {
      throw new ConflictError(
        `Only ${maxAllowed} ${maxAllowed === 1 ? "unit is" : "units are"} available for this timepiece.`,
      );
    }

    await upsertUserCartItem(cart.id, watchId, nextQty);
    return getCart();
  }

  const guestItems = await readGuestCartItems();
  const nextItems: GuestCartItem[] = [...guestItems];
  const existingIdx = nextItems.findIndex((i) => i.watchId === watchId);
  const currentQty = existingIdx >= 0 ? (nextItems[existingIdx]?.quantity ?? 0) : 0;
  const nextQty = currentQty + quantity;

  if (nextQty > maxAllowed) {
    throw new ConflictError(
      `Only ${maxAllowed} ${maxAllowed === 1 ? "unit is" : "units are"} available for this timepiece.`,
    );
  }

  if (existingIdx >= 0) {
    nextItems[existingIdx] = { watchId, quantity: nextQty };
  } else {
    nextItems.push({ watchId, quantity: nextQty });
  }

  await writeGuestCartItems(nextItems);
  return getCart();
}

export async function updateCartItemQuantity(itemId: string, quantity: number): Promise<CartDto> {
  const session = await getSession();

  if (session) {
    const cart = await ensureUserCart(session.userId);
    const item = await findUserCartItemById(cart.id, itemId);
    if (!item) {
      throw new NotFoundError("Cart item not found.");
    }
    if (!item.watch.isActive || item.watch.stockQty <= 0) {
      throw new ConflictError("This timepiece is currently out of stock.");
    }

    const maxAllowed = Math.min(item.watch.stockQty, MAX_QTY_PER_ITEM);
    if (quantity > maxAllowed) {
      throw new ConflictError(
        `Only ${maxAllowed} ${maxAllowed === 1 ? "unit is" : "units are"} available.`,
      );
    }

    await updateUserCartItemQuantity(item.id, quantity);
    return getCart();
  }

  // For guests, itemId matches watchId.
  const guestItems = await readGuestCartItems();
  const index = guestItems.findIndex((i) => i.watchId === itemId);
  if (index < 0) {
    throw new NotFoundError("Cart item not found.");
  }

  const watch = await findWatchById(itemId);
  if (!watch || watch.stockQty <= 0) {
    throw new ConflictError("This timepiece is currently out of stock.");
  }

  const maxAllowed = Math.min(watch.stockQty, MAX_QTY_PER_ITEM);
  if (quantity > maxAllowed) {
    throw new ConflictError(
      `Only ${maxAllowed} ${maxAllowed === 1 ? "unit is" : "units are"} available.`,
    );
  }

  const nextItems = [...guestItems];
  nextItems[index] = { watchId: itemId, quantity };
  await writeGuestCartItems(nextItems);
  return getCart();
}

export async function removeCartItem(itemId: string): Promise<CartDto> {
  const session = await getSession();

  if (session) {
    const cart = await ensureUserCart(session.userId);
    const item = await findUserCartItemById(cart.id, itemId);
    if (!item) {
      throw new NotFoundError("Cart item not found.");
    }

    await deleteUserCartItem(item.id);
    return getCart();
  }

  const guestItems = await readGuestCartItems();
  const nextItems = guestItems.filter((i) => i.watchId !== itemId);
  if (nextItems.length === guestItems.length) {
    throw new NotFoundError("Cart item not found.");
  }

  await writeGuestCartItems(nextItems);
  return getCart();
}

export async function mergeGuestCartIntoUserCart(userId: string): Promise<void> {
  const guestItems = await readGuestCartItems();
  if (guestItems.length === 0) {
    return;
  }

  const cart = await ensureUserCart(userId);
  const watches = await findWatchesByIds(guestItems.map((i) => i.watchId));
  const watchMap = new Map(watches.map((w) => [w.id, w]));

  for (const guestItem of guestItems) {
    const watch = watchMap.get(guestItem.watchId);
    if (!watch || !watch.isActive || watch.stockQty <= 0) {
      continue;
    }

    const existing = await findUserCartItemByWatch(cart.id, watch.id);
    const maxAllowed = Math.min(watch.stockQty, MAX_QTY_PER_ITEM);
    const mergedQty = Math.min((existing?.quantity ?? 0) + guestItem.quantity, maxAllowed);
    if (mergedQty >= 1) {
      await upsertUserCartItem(cart.id, watch.id, mergedQty);
    }
  }

  await clearGuestCartCookie();
}
