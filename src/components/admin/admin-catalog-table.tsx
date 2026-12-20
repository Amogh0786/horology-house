"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatShortInrFromPaise } from "@/lib/catalog";
import type { AdminWatchDto } from "@/services/admin.service";

interface RowDraft {
  mrpRupees: string;
  sellingRupees: string;
  stockQty: string;
}

export function AdminCatalogTable({
  initialWatches,
  brands,
  currentQuery,
  currentBrand,
  currentStatus,
}: {
  initialWatches: AdminWatchDto[];
  brands: string[];
  currentQuery: string;
  currentBrand: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [watches, setWatches] = useState<AdminWatchDto[]>(initialWatches);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; message: string } | null>(null);

  const [q, setQ] = useState(currentQuery);
  const [brand, setBrand] = useState(currentBrand);
  const [status, setStatus] = useState(currentStatus);

  function getDraft(watch: AdminWatchDto): RowDraft {
    return (
      drafts[watch.id] ?? {
        mrpRupees: Math.round(watch.mrpPaise / 100).toString(),
        sellingRupees: Math.round(watch.sellingPricePaise / 100).toString(),
        stockQty: watch.stockQty.toString(),
      }
    );
  }

  function updateDraft(watch: AdminWatchDto, patch: Partial<RowDraft>) {
    const base = getDraft(watch);
    setDrafts((prev) => ({
      ...prev,
      [watch.id]: { ...base, ...patch },
    }));
  }

  function applyFilters(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (brand) params.set("brand", brand);
    if (status && status !== "all") params.set("status", status);
    const qs = params.toString();
    router.push(qs ? `/admin/catalog?${qs}` : "/admin/catalog");
  }

  async function saveQuickEdit(watch: AdminWatchDto) {
    const draft = getDraft(watch);
    const mrpPaise = Math.round(Number(draft.mrpRupees) * 100);
    const sellingPricePaise = Math.round(Number(draft.sellingRupees) * 100);
    const stockQty = Math.trunc(Number(draft.stockQty));

    if (
      !Number.isFinite(mrpPaise) ||
      mrpPaise <= 0 ||
      !Number.isFinite(sellingPricePaise) ||
      sellingPricePaise <= 0
    ) {
      setFeedback({ type: "err", message: "MRP and Selling Price must be positive amounts." });
      return;
    }
    if (sellingPricePaise > mrpPaise) {
      setFeedback({ type: "err", message: "Selling price cannot exceed MRP." });
      return;
    }
    if (!Number.isFinite(stockQty) || stockQty < 0) {
      setFeedback({ type: "err", message: "Stock quantity cannot be negative." });
      return;
    }

    setBusyId(watch.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/watches/${watch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mrpPaise, sellingPricePaise, stockQty }),
      });
      const json = (await res.json()) as {
        watch?: AdminWatchDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.watch) {
        setFeedback({ type: "err", message: json.error?.message ?? "Update failed." });
        return;
      }
      setWatches((prev) => prev.map((w) => (w.id === watch.id ? json.watch! : w)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[watch.id];
        return next;
      });
      setFeedback({
        type: "ok",
        message: `Updated ${watch.brand} ${watch.name} (${formatShortInrFromPaise(json.watch.sellingPricePaise)}, stock ${json.watch.stockQty}).`,
      });
    } catch {
      setFeedback({ type: "err", message: "Network error while saving watch." });
    } finally {
      setBusyId(null);
    }
  }

  async function toggleArchive(watch: AdminWatchDto) {
    setBusyId(watch.id);
    setFeedback(null);
    try {
      const res = watch.isActive
        ? await fetch(`/api/admin/watches/${watch.id}`, { method: "DELETE" })
        : await fetch(`/api/admin/watches/${watch.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive: true }),
          });

      const json = (await res.json()) as {
        watch?: AdminWatchDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.watch) {
        setFeedback({ type: "err", message: json.error?.message ?? "Status change failed." });
        return;
      }
      setWatches((prev) => prev.map((w) => (w.id === watch.id ? json.watch! : w)));
      setFeedback({
        type: "ok",
        message: json.watch.isActive
          ? `Restored ${watch.brand} ${watch.name} to active catalog.`
          : `Archived ${watch.brand} ${watch.name}.`,
      });
    } catch {
      setFeedback({ type: "err", message: "Network error while changing watch status." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={applyFilters}
        className="flex flex-wrap items-end gap-3 rounded-sm border border-border bg-card p-4"
      >
        <div className="min-w-[180px] flex-1">
          <label
            htmlFor="cat-q"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Search
          </label>
          <input
            id="cat-q"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Brand, model, SKU, ref..."
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="cat-brand"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Brand
          </label>
          <select
            id="cat-brand"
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
            htmlFor="cat-status"
            className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Status
          </label>
          <select
            id="cat-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <Button type="submit" size="sm" variant="outline">
          Filter
        </Button>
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

      <div className="overflow-x-auto rounded-sm border border-border bg-card">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-border bg-background text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-3">Timepiece</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">MRP (&#8377;)</th>
              <th className="px-3 py-3">Selling (&#8377;)</th>
              <th className="px-3 py-3">Stock</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {watches.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                  No timepieces matched your filter.
                </td>
              </tr>
            ) : (
              watches.map((watch) => {
                const draft = getDraft(watch);
                const isDirty = Boolean(drafts[watch.id]);
                const thumb = watch.images[0]?.url ?? "/images/watch-placeholder.svg";
                return (
                  <tr key={watch.id} className={watch.isActive ? "" : "opacity-65"}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-12 w-10 shrink-0 overflow-hidden rounded-sm border border-border bg-studio">
                          <Image
                            src={thumb}
                            alt={watch.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                            {watch.brand}
                          </p>
                          <Link
                            href={`/admin/catalog/${watch.id}`}
                            className="font-medium text-foreground hover:underline"
                          >
                            {watch.name}
                          </Link>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {watch.sku}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-block rounded-sm border border-border bg-background px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] uppercase">
                        {watch.isActive ? "Active" : "Archived"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={1}
                        aria-label={`MRP in rupees for ${watch.name}`}
                        value={draft.mrpRupees}
                        onChange={(e) => updateDraft(watch, { mrpRupees: e.target.value })}
                        className="h-8 w-28 rounded-sm border border-border bg-background px-2 text-xs tabular-nums focus:border-foreground focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={1}
                        aria-label={`Selling price in rupees for ${watch.name}`}
                        value={draft.sellingRupees}
                        onChange={(e) => updateDraft(watch, { sellingRupees: e.target.value })}
                        className="h-8 w-28 rounded-sm border border-border bg-background px-2 text-xs tabular-nums focus:border-foreground focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Stock quantity for ${watch.name}`}
                        value={draft.stockQty}
                        onChange={(e) => updateDraft(watch, { stockQty: e.target.value })}
                        className="h-8 w-20 rounded-sm border border-border bg-background px-2 text-xs tabular-nums focus:border-foreground focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {isDirty && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyId === watch.id}
                            onClick={() => void saveQuickEdit(watch)}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Save
                          </Button>
                        )}
                        <Link
                          href={`/admin/catalog/${watch.id}`}
                          className="inline-flex h-8 items-center rounded-sm border border-border bg-background px-2.5 text-[11px] font-medium text-foreground hover:bg-muted"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === watch.id}
                          onClick={() => void toggleArchive(watch)}
                          aria-label={
                            watch.isActive ? `Archive ${watch.name}` : `Restore ${watch.name}`
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-border bg-background text-muted-foreground hover:text-foreground disabled:opacity-50"
                        >
                          {watch.isActive ? (
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
