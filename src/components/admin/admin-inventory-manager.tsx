"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  STOCK_MOVEMENT_REASON_LABELS,
  formatShortInrFromPaise,
  type StockMovementReasonKey,
} from "@/lib/catalog";
import type {
  AdminInventoryItemDto,
  AdminInventorySummaryDto,
  AdminStockMovementDto,
} from "@/services/admin-inventory.service";

type AdjustAction = "IN_STORE_SALE" | "RESTOCK" | "MANUAL_ADJUSTMENT";

const ACTION_OPTIONS: readonly { value: AdjustAction; label: string; hint: string }[] = [
  {
    value: "IN_STORE_SALE",
    label: "In-Store Sale",
    hint: "Deduct units sold directly at your physical shop counter.",
  },
  {
    value: "RESTOCK",
    label: "Restock (Purchased Stock)",
    hint: "Add newly received units from your brand or distributor.",
  },
  {
    value: "MANUAL_ADJUSTMENT",
    label: "Set Exact Physical Count",
    hint: "Reconcile the exact unit count after a physical audit.",
  },
];

function getStockBadge(qty: number): { label: string; className: string } {
  if (qty <= 0) {
    return {
      label: "Out of Stock",
      className: "border-foreground/50 bg-foreground text-background",
    };
  }
  if (qty <= 2) {
    return {
      label: `Low · ${qty} left`,
      className: "border-accent bg-background text-accent-text",
    };
  }
  return {
    label: `In Stock · ${qty}`,
    className: "border-border bg-background text-foreground",
  };
}

function formatMovementDate(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getReasonBadgeClass(reason: StockMovementReasonKey): string {
  if (
    reason === "RESTOCK" ||
    reason === "ORDER_CANCELLED_RESTOCK" ||
    reason === "INITIAL_CATALOG"
  ) {
    return "border-accent/60 bg-background text-accent-text";
  }
  return "border-border bg-background text-foreground";
}

export function AdminInventoryManager({
  initialItems,
  initialSummary,
  initialMovements,
  brands,
  currentQuery,
  currentBrand,
  currentStockStatus,
  currentStatus,
}: {
  initialItems: AdminInventoryItemDto[];
  initialSummary: AdminInventorySummaryDto;
  initialMovements: AdminStockMovementDto[];
  brands: string[];
  currentQuery: string;
  currentBrand: string;
  currentStockStatus: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<AdminInventoryItemDto[]>(initialItems);
  const [summary, setSummary] = useState<AdminInventorySummaryDto>(initialSummary);
  const [movements, setMovements] = useState<AdminStockMovementDto[]>(initialMovements);

  const [q, setQ] = useState(currentQuery);
  const [brand, setBrand] = useState(currentBrand);
  const [stockStatus, setStockStatus] = useState(currentStockStatus);
  const [status, setStatus] = useState(currentStatus);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; message: string } | null>(null);

  const [dialogWatch, setDialogWatch] = useState<AdminInventoryItemDto | null>(null);
  const [dialogAction, setDialogAction] = useState<AdjustAction>("IN_STORE_SALE");
  const [dialogQty, setDialogQty] = useState("1");
  const [dialogNote, setDialogNote] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [removeDialogWatch, setRemoveDialogWatch] = useState<AdminInventoryItemDto | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  useEffect(() => {
    if (!dialogWatch && !removeDialogWatch) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDialogWatch(null);
        setRemoveDialogWatch(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dialogWatch, removeDialogWatch]);

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (brand) params.set("brand", brand);
    if (stockStatus && stockStatus !== "all") params.set("stockStatus", stockStatus);
    if (status && status !== "active") params.set("status", status);
    const qs = params.toString();
    router.push(qs ? `/admin/inventory?${qs}` : "/admin/inventory");
  }

  function openAdjustDialog(watch: AdminInventoryItemDto, defaultAction: AdjustAction) {
    setDialogWatch(watch);
    setDialogAction(defaultAction);
    setDialogQty(defaultAction === "MANUAL_ADJUSTMENT" ? String(watch.stockQty) : "1");
    setDialogNote("");
    setDialogError(null);
  }

  function applyLocalMovement(
    previousWatch: AdminInventoryItemDto,
    updatedWatch: AdminInventoryItemDto,
    movement: AdminStockMovementDto | null,
  ) {
    setItems((prev) => prev.map((w) => (w.id === updatedWatch.id ? updatedWatch : w)));
    if (movement) {
      setMovements((prev) => [movement, ...prev].slice(0, 30));
    }
    if (updatedWatch.isActive && movement) {
      const delta = updatedWatch.stockQty - previousWatch.stockQty;
      setSummary((prev) => {
        const prevLow = previousWatch.stockQty >= 1 && previousWatch.stockQty <= 2 ? 1 : 0;
        const nextLow = updatedWatch.stockQty >= 1 && updatedWatch.stockQty <= 2 ? 1 : 0;
        const prevOut = previousWatch.stockQty === 0 ? 1 : 0;
        const nextOut = updatedWatch.stockQty === 0 ? 1 : 0;
        return {
          ...prev,
          totalUnits: Math.max(0, prev.totalUnits + delta),
          totalSellingValuePaise: Math.max(
            0,
            prev.totalSellingValuePaise + delta * updatedWatch.sellingPricePaise,
          ),
          totalMrpValuePaise: Math.max(0, prev.totalMrpValuePaise + delta * updatedWatch.mrpPaise),
          lowStockCount: Math.max(0, prev.lowStockCount - prevLow + nextLow),
          outOfStockCount: Math.max(0, prev.outOfStockCount - prevOut + nextOut),
          inStoreSold30d:
            movement.reason === "IN_STORE_SALE"
              ? prev.inStoreSold30d + Math.abs(movement.deltaQty)
              : prev.inStoreSold30d,
        };
      });
    }
  }

  async function submitAdjustment(params: {
    watch: AdminInventoryItemDto;
    action: AdjustAction;
    quantity: number;
    note?: string;
  }): Promise<boolean> {
    setBusyId(params.watch.id);
    setFeedback(null);
    setDialogError(null);
    try {
      const res = await fetch(`/api/admin/inventory/${params.watch.id}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: params.action,
          quantity: params.quantity,
          note: params.note?.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        watch?: AdminInventoryItemDto;
        movement?: AdminStockMovementDto | null;
        error?: { message?: string };
      };
      if (!res.ok || !json.watch) {
        const message = json.error?.message ?? "Could not adjust stock.";
        setFeedback({ type: "err", message });
        setDialogError(message);
        return false;
      }

      applyLocalMovement(params.watch, json.watch, json.movement ?? null);
      const label = STOCK_MOVEMENT_REASON_LABELS[params.action];
      setFeedback({
        type: "ok",
        message: `${label}: ${params.watch.brand} ${params.watch.name} is now ${json.watch.stockQty} in stock.`,
      });
      router.refresh();
      return true;
    } catch {
      const message = "Network error while updating stock.";
      setFeedback({ type: "err", message });
      setDialogError(message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function handleDialogSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialogWatch) {
      return;
    }
    const parsedQty = Math.trunc(Number(dialogQty));
    if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      setDialogError("Quantity must be zero or a positive whole number.");
      return;
    }
    if (dialogAction !== "MANUAL_ADJUSTMENT" && parsedQty < 1) {
      setDialogError("Quantity must be at least 1 for in-store sales and restocks.");
      return;
    }
    const ok = await submitAdjustment({
      watch: dialogWatch,
      action: dialogAction,
      quantity: parsedQty,
      note: dialogNote,
    });
    if (ok) {
      setDialogWatch(null);
    }
  }

  async function toggleModelListing(watch: AdminInventoryItemDto): Promise<boolean> {
    setBusyId(watch.id);
    setFeedback(null);
    setRemoveError(null);
    const archiving = watch.isActive;
    try {
      const res = archiving
        ? await fetch(`/api/admin/watches/${watch.id}`, { method: "DELETE" })
        : await fetch(`/api/admin/watches/${watch.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive: true }),
          });

      const json = (await res.json()) as {
        watch?: {
          id: string;
          isActive: boolean;
          stockQty: number;
          sellingPricePaise: number;
          mrpPaise: number;
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.watch) {
        const message =
          json.error?.message ??
          (archiving ? "Could not remove model." : "Could not restore model.");
        setFeedback({ type: "err", message });
        setRemoveError(message);
        return false;
      }

      const nextIsActive = json.watch.isActive;
      setItems((prev) => {
        if (
          (currentStatus === "active" && !nextIsActive) ||
          (currentStatus === "archived" && nextIsActive)
        ) {
          return prev.filter((item) => item.id !== watch.id);
        }
        return prev.map((item) =>
          item.id === watch.id ? { ...item, isActive: nextIsActive } : item,
        );
      });

      const sign = nextIsActive ? 1 : -1;
      const isLow = watch.stockQty >= 1 && watch.stockQty <= 2 ? 1 : 0;
      const isOut = watch.stockQty === 0 ? 1 : 0;
      setSummary((prev) => ({
        ...prev,
        totalUnits: Math.max(0, prev.totalUnits + sign * watch.stockQty),
        totalSellingValuePaise: Math.max(
          0,
          prev.totalSellingValuePaise + sign * watch.stockQty * watch.sellingPricePaise,
        ),
        totalMrpValuePaise: Math.max(
          0,
          prev.totalMrpValuePaise + sign * watch.stockQty * watch.mrpPaise,
        ),
        lowStockCount: Math.max(0, prev.lowStockCount + sign * isLow),
        outOfStockCount: Math.max(0, prev.outOfStockCount + sign * isOut),
      }));

      setFeedback({
        type: "ok",
        message: nextIsActive
          ? `Restored ${watch.brand} ${watch.name} back to active inventory.`
          : `Removed ${watch.brand} ${watch.name} from active inventory. Orders and stock history are preserved (restore anytime under Archived).`,
      });
      router.refresh();
      return true;
    } catch {
      const message = "Network error while updating model listing.";
      setFeedback({ type: "err", message });
      setRemoveError(message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-sm border border-border bg-card p-4">
          <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Total Units
          </p>
          <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
            {summary.totalUnits}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
            {summary.totalReservedUnits > 0
              ? `${summary.totalReservedUnits} held in checkout`
              : "Active catalog stock"}
          </p>
        </div>
        <div className="rounded-sm border border-border bg-card p-4">
          <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Inventory Value
          </p>
          <p className="mt-2 font-serif text-xl text-foreground tabular-nums">
            {formatShortInrFromPaise(summary.totalSellingValuePaise)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">At current selling price</p>
        </div>
        <div className="rounded-sm border border-border bg-card p-4">
          <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Low Stock (1–2)
          </p>
          <p className="mt-2 font-serif text-2xl text-accent-text tabular-nums">
            {summary.lowStockCount}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Reorder soon</p>
        </div>
        <div className="rounded-sm border border-border bg-card p-4">
          <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Out of Stock
          </p>
          <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
            {summary.outOfStockCount}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Unavailable online</p>
        </div>
        <div className="rounded-sm border border-border bg-card p-4">
          <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Shop Sales (30d)
          </p>
          <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
            {summary.inStoreSold30d}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Recorded manually</p>
        </div>
        <div className="rounded-sm border border-border bg-card p-4">
          <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Online / COD (30d)
          </p>
          <p className="mt-2 font-serif text-2xl text-foreground tabular-nums">
            {summary.onlineSold30d}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Auto-deducted</p>
        </div>
      </div>

      {/* Filters */}
      <form
        onSubmit={applyFilters}
        className="flex flex-wrap items-end gap-3 rounded-sm border border-border bg-card p-4"
      >
        <div className="min-w-[180px] flex-1">
          <label
            htmlFor="inv-q"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Search
          </label>
          <input
            id="inv-q"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Brand, model, SKU, ref..."
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="inv-brand"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Brand
          </label>
          <select
            id="inv-brand"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="">All Brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="inv-stock-status"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Availability
          </label>
          <select
            id="inv-stock-status"
            value={stockStatus}
            onChange={(e) => setStockStatus(e.target.value)}
            className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="all">All Stock Levels</option>
            <option value="in_stock">In Stock (3+)</option>
            <option value="low_stock">Low Stock (1–2)</option>
            <option value="out_of_stock">Out of Stock (0)</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="inv-status"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Listing
          </label>
          <select
            id="inv-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="active">Active Only</option>
            <option value="archived">Archived</option>
            <option value="all">All</option>
          </select>
        </div>
        <Button type="submit" size="sm" variant="outline">
          Filter
        </Button>
        <Link
          href="/admin/catalog/new"
          className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-foreground px-3.5 text-[11px] font-medium tracking-[0.12em] text-background uppercase hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Model
        </Link>
      </form>

      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`rounded-sm border px-4 py-3 text-xs ${
            feedback.type === "err"
              ? "border-foreground/30 bg-muted text-foreground"
              : "border-accent/60 bg-card text-foreground"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Inventory Table */}
      <div className="overflow-x-auto rounded-sm border border-border bg-card">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="border-b border-border bg-background text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-3">Timepiece</th>
              <th className="px-3 py-3">Selling Price</th>
              <th className="px-3 py-3">Availability</th>
              <th className="px-3 py-3 text-right">Stock Value</th>
              <th className="px-4 py-3 text-right">Quick Adjustments</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  No timepieces matched your filter.{" "}
                  <Link
                    href="/admin/catalog/new"
                    className="text-foreground underline underline-offset-4"
                  >
                    Add a new model
                  </Link>
                  .
                </td>
              </tr>
            ) : (
              items.map((watch) => {
                const badge = getStockBadge(watch.stockQty);
                const isBusy = busyId === watch.id;
                return (
                  <tr key={watch.id} className={watch.isActive ? "" : "opacity-65"}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-12 w-10 shrink-0 overflow-hidden rounded-sm border border-border bg-studio">
                          <Image
                            src={watch.thumbnailUrl}
                            alt={watch.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                            {watch.brand}
                          </p>
                          <Link
                            href={`/admin/catalog/${watch.id}`}
                            className="font-medium text-foreground underline-offset-4 hover:underline"
                          >
                            {watch.name}
                          </Link>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {watch.sku} &middot; Ref. {watch.referenceNumber}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-foreground tabular-nums">
                        {formatShortInrFromPaise(watch.sellingPricePaise)}
                      </p>
                      <Link
                        href={`/admin/catalog/${watch.id}`}
                        className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase underline-offset-2 hover:text-foreground hover:underline"
                      >
                        Edit price / photos
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-sm border px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] uppercase tabular-nums ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {watch.reservedQty > 0 && (
                        <p className="mt-1 text-[11px] text-accent-text tabular-nums">
                          {watch.reservedQty} held in checkout &middot; {watch.availableQty} free
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-foreground tabular-nums">
                      {formatShortInrFromPaise(watch.stockQty * watch.sellingPricePaise)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {watch.isActive ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy || watch.availableQty < 1}
                              onClick={() =>
                                void submitAdjustment({
                                  watch,
                                  action: "IN_STORE_SALE",
                                  quantity: 1,
                                  note: "Quick −1 in-store sale",
                                })
                              }
                              aria-label={`Record 1 in-store sale for ${watch.name}`}
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />1 Sale
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => openAdjustDialog(watch, "RESTOCK")}
                              aria-label={`Restock ${watch.name}`}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Restock
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => openAdjustDialog(watch, "MANUAL_ADJUSTMENT")}
                              aria-label={`Adjust stock count for ${watch.name}`}
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                              Set
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => {
                                setRemoveError(null);
                                setRemoveDialogWatch(watch);
                              }}
                              aria-label={`Remove ${watch.name} from inventory`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Remove
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void toggleModelListing(watch)}
                            aria-label={`Restore ${watch.name} to active inventory`}
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Restore
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Audit Ledger: Recent Stock Movements */}
      <section className="rounded-sm border border-border bg-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Recent Stock Movements
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Automatic online/COD order deductions, cancellations, manual shop sales, and restocks.
            </p>
          </div>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            Last {movements.length} events
          </span>
        </div>

        {movements.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No stock movements recorded yet. New online orders, in-store sales, and restocks will
            appear here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-border text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                <tr>
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">Timepiece</th>
                  <th className="py-2 pr-3">Reason</th>
                  <th className="py-2 pr-3 text-right">Change</th>
                  <th className="py-2 pr-3 text-right">Before &rarr; After</th>
                  <th className="py-2 pr-3">Note / Order</th>
                  <th className="py-2 text-right">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {movements.map((mv) => {
                  const isPositive = mv.deltaQty > 0;
                  return (
                    <tr key={mv.id}>
                      <td className="py-3 pr-3 whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatMovementDate(mv.createdAt)}
                      </td>
                      <td className="py-3 pr-3">
                        <Link
                          href={`/admin/catalog/${mv.watch.id}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {mv.watch.brand} {mv.watch.name}
                        </Link>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {mv.watch.sku}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-block rounded-sm border px-2 py-0.5 text-[10px] font-medium tracking-[0.08em] uppercase ${getReasonBadgeClass(mv.reason)}`}
                        >
                          {STOCK_MOVEMENT_REASON_LABELS[mv.reason]}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right font-medium tabular-nums">
                        <span className="inline-flex items-center justify-end gap-0.5">
                          {isPositive ? (
                            <ArrowUpRight
                              className="h-3.5 w-3.5 text-accent-text"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowDownRight
                              className="h-3.5 w-3.5 text-foreground"
                              aria-hidden="true"
                            />
                          )}
                          {isPositive ? `+${mv.deltaQty}` : mv.deltaQty}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right text-muted-foreground tabular-nums">
                        {mv.previousQty} &rarr; {mv.newQty}
                      </td>
                      <td className="py-3 pr-3 text-muted-foreground">
                        {mv.order ? (
                          <Link
                            href={`/admin/orders/${mv.order.id}`}
                            className="text-foreground underline underline-offset-2"
                          >
                            {mv.order.orderNumber}
                          </Link>
                        ) : (
                          (mv.note ?? "—")
                        )}
                      </td>
                      <td className="py-3 text-right text-muted-foreground">{mv.actorName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Accessible Stock Adjustment Dialog */}
      {dialogWatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#111111]/45"
            aria-hidden="true"
            onClick={() => setDialogWatch(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="adjust-stock-title"
            className="relative z-10 w-full max-w-md rounded-sm border border-border bg-card p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                  {dialogWatch.brand} &middot; {dialogWatch.sku}
                </p>
                <h2
                  id="adjust-stock-title"
                  className="mt-1 font-serif text-xl font-normal text-foreground"
                >
                  {dialogWatch.name}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  Current stock: <strong className="text-foreground">{dialogWatch.stockQty}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDialogWatch(null)}
                aria-label="Close stock adjustment dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleDialogSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="adjust-action"
                  className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                >
                  Adjustment Type
                </label>
                <select
                  id="adjust-action"
                  value={dialogAction}
                  onChange={(e) => {
                    const next = e.target.value as AdjustAction;
                    setDialogAction(next);
                    setDialogQty(next === "MANUAL_ADJUSTMENT" ? String(dialogWatch.stockQty) : "1");
                    setDialogError(null);
                  }}
                  className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                >
                  {ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {ACTION_OPTIONS.find((opt) => opt.value === dialogAction)?.hint}
                </p>
              </div>

              <div>
                <label
                  htmlFor="adjust-qty"
                  className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                >
                  {dialogAction === "MANUAL_ADJUSTMENT" ? "New Exact Quantity" : "Quantity"}
                </label>
                <input
                  id="adjust-qty"
                  type="number"
                  min={dialogAction === "MANUAL_ADJUSTMENT" ? 0 : 1}
                  max={10000}
                  required
                  value={dialogQty}
                  onChange={(e) => setDialogQty(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm tabular-nums focus:border-foreground focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="adjust-note"
                  className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                >
                  Note (Optional)
                </label>
                <input
                  id="adjust-note"
                  type="text"
                  maxLength={240}
                  value={dialogNote}
                  onChange={(e) => setDialogNote(e.target.value)}
                  placeholder={
                    dialogAction === "IN_STORE_SALE"
                      ? "e.g. Walk-in invoice #204"
                      : dialogAction === "RESTOCK"
                        ? "e.g. Supplier delivery PO-118"
                        : "e.g. End-of-day vault count"
                  }
                  className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
                />
              </div>

              {dialogError && (
                <p
                  role="alert"
                  className="rounded-sm border border-foreground/30 bg-muted px-3 py-2 text-xs text-foreground"
                >
                  {dialogError}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={() => setDialogWatch(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busyId === dialogWatch.id}>
                  {busyId === dialogWatch.id ? "Saving..." : "Confirm Adjustment"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Accessible Remove Model Confirmation Dialog */}
      {removeDialogWatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#111111]/45"
            aria-hidden="true"
            onClick={() => setRemoveDialogWatch(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-model-title"
            className="relative z-10 w-full max-w-md rounded-sm border border-border bg-card p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                  {removeDialogWatch.brand} &middot; {removeDialogWatch.sku}
                </p>
                <h2
                  id="remove-model-title"
                  className="mt-1 font-serif text-xl font-normal text-foreground"
                >
                  Remove {removeDialogWatch.name}?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRemoveDialogWatch(null)}
                aria-label="Close remove model dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-muted-foreground">
              <p>
                This removes{" "}
                <strong className="text-foreground">
                  {removeDialogWatch.brand} {removeDialogWatch.name}
                </strong>{" "}
                from your live storefront and active inventory totals.
              </p>
              <p>
                Historical orders, invoices, and stock movement logs are safely preserved. You can
                restore this model anytime by switching the{" "}
                <strong className="text-foreground">Listing</strong> filter to{" "}
                <strong className="text-foreground">Archived</strong>.
              </p>
            </div>

            {removeError && (
              <p
                role="alert"
                className="mt-3 rounded-sm border border-foreground/30 bg-muted px-3 py-2 text-xs text-foreground"
              >
                {removeError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="outline" onClick={() => setRemoveDialogWatch(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={busyId === removeDialogWatch.id}
                onClick={() => {
                  void toggleModelListing(removeDialogWatch).then((ok) => {
                    if (ok) {
                      setRemoveDialogWatch(null);
                    }
                  });
                }}
              >
                {busyId === removeDialogWatch.id ? "Removing..." : "Remove Model"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
