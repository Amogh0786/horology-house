"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export interface ClientCartItem {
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

export interface ClientCartState {
  items: ClientCartItem[];
  itemCount: number;
  subtotalPaise: number;
  shippingPaise: number;
  taxIncludedPaise: number;
  totalPaise: number;
  isAuthenticated: boolean;
  warnings: string[];
}

const EMPTY_CART: ClientCartState = {
  items: [],
  itemCount: 0,
  subtotalPaise: 0,
  shippingPaise: 0,
  taxIncludedPaise: 0,
  totalPaise: 0,
  isAuthenticated: false,
  warnings: [],
};

interface CartContextValue {
  cart: ClientCartState;
  isOpen: boolean;
  isInitialLoading: boolean;
  mutatingWatchId: string | null;
  mutatingItemId: string | null;
  error: string | null;
  announcement: string;
  openCart: () => void;
  closeCart: () => void;
  clearError: () => void;
  refreshCart: () => Promise<void>;
  addToCart: (watchId: string, quantity?: number) => Promise<boolean>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

async function parseCartError(response: Response): Promise<string> {
  try {
    const json = (await response.json()) as { error?: { message?: string } };
    return json.error?.message ?? "Unable to update your bag. Please try again.";
  } catch {
    return "Unable to update your bag. Please try again.";
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<ClientCartState>(EMPTY_CART);
  const [isOpen, setIsOpen] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [mutatingWatchId, setMutatingWatchId] = useState<string | null>(null);
  const [mutatingItemId, setMutatingItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const lockRef = useRef(false);

  const refreshCart = useCallback(async () => {
    try {
      const response = await fetch("/api/cart", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as ClientCartState;
        setCart(data);
      }
    } catch {
      // Preserve current state on transient network failure.
    } finally {
      setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/cart", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok || cancelled) {
          return;
        }
        const data = (await response.json()) as ClientCartState;
        if (!cancelled) {
          setCart(data);
        }
      })
      .catch(() => {
        // Preserve empty state on transient network failure.
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitialLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const openCart = useCallback(() => {
    setIsOpen(true);
    void refreshCart();
  }, [refreshCart]);

  const closeCart = useCallback(() => {
    setIsOpen(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const addToCart = useCallback(async (watchId: string, quantity = 1): Promise<boolean> => {
    if (lockRef.current) {
      return false;
    }
    lockRef.current = true;
    setMutatingWatchId(watchId);
    setError(null);

    try {
      const response = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ watchId, quantity }),
      });

      if (!response.ok) {
        const message = await parseCartError(response);
        setError(message);
        setAnnouncement(message);
        return false;
      }

      const nextCart = (await response.json()) as ClientCartState;
      setCart(nextCart);
      setIsOpen(true);
      setAnnouncement(
        `Added to bag. ${nextCart.itemCount} ${nextCart.itemCount === 1 ? "item" : "items"} in bag.`,
      );
      return true;
    } catch {
      const msg = "Network error while adding this timepiece. Please try again.";
      setError(msg);
      setAnnouncement(msg);
      return false;
    } finally {
      setMutatingWatchId(null);
      lockRef.current = false;
    }
  }, []);

  const updateQuantity = useCallback(async (itemId: string, quantity: number): Promise<void> => {
    if (lockRef.current) {
      return;
    }
    lockRef.current = true;
    setMutatingItemId(itemId);
    setError(null);

    try {
      const response = await fetch(`/api/cart/items/${encodeURIComponent(itemId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });

      if (!response.ok) {
        const message = await parseCartError(response);
        setError(message);
        setAnnouncement(message);
        return;
      }

      const nextCart = (await response.json()) as ClientCartState;
      setCart(nextCart);
      setAnnouncement(`Quantity updated. ${nextCart.itemCount} items in bag.`);
    } catch {
      setError("Network error while updating quantity.");
    } finally {
      setMutatingItemId(null);
      lockRef.current = false;
    }
  }, []);

  const removeItem = useCallback(async (itemId: string): Promise<void> => {
    if (lockRef.current) {
      return;
    }
    lockRef.current = true;
    setMutatingItemId(itemId);
    setError(null);

    try {
      const response = await fetch(`/api/cart/items/${encodeURIComponent(itemId)}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const message = await parseCartError(response);
        setError(message);
        return;
      }

      const nextCart = (await response.json()) as ClientCartState;
      setCart(nextCart);
      setAnnouncement(`Item removed. ${nextCart.itemCount} items in bag.`);
    } catch {
      setError("Network error while removing item.");
    } finally {
      setMutatingItemId(null);
      lockRef.current = false;
    }
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      isOpen,
      isInitialLoading,
      mutatingWatchId,
      mutatingItemId,
      error,
      announcement,
      openCart,
      closeCart,
      clearError,
      refreshCart,
      addToCart,
      updateQuantity,
      removeItem,
    }),
    [
      cart,
      isOpen,
      isInitialLoading,
      mutatingWatchId,
      mutatingItemId,
      error,
      announcement,
      openCart,
      closeCart,
      clearError,
      refreshCart,
      addToCart,
      updateQuantity,
      removeItem,
    ],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
