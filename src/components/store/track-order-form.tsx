"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { OrderTimeline } from "@/components/store/order-timeline";
import { Button } from "@/components/ui/button";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, formatShortInrFromPaise } from "@/lib/catalog";
import type { OrderDto } from "@/services/order.service";

export function TrackOrderForm() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderDto | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, email }),
      });

      if (!response.ok) {
        const json = (await response.json()) as { error?: { message?: string } };
        setError(
          json.error?.message ?? "No matching order found for the supplied order number and email.",
        );
        setResult(null);
        return;
      }

      const data = (await response.json()) as { order: OrderDto };
      setResult(data.order);
    } catch {
      setError("Network error while looking up your order. Please try again.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-sm border border-border bg-card p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="track-order-number"
              className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
            >
              Order Number
            </label>
            <input
              id="track-order-number"
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. HH-2026-1002"
              className="mt-2 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground tabular-nums placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="track-email"
              className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
            >
              Order Email
            </label>
            <input
              id="track-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-2 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-sm border border-border bg-muted px-4 py-3 text-xs text-foreground"
          >
            {error}
          </p>
        )}

        <div className="mt-6">
          <Button type="submit" size="lg" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Locating Order...
              </>
            ) : (
              "Track Order"
            )}
          </Button>
        </div>
      </form>

      {result && (
        <section className="rounded-sm border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
            <div>
              <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
                Order Reference
              </p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-foreground tabular-nums">
                {result.orderNumber}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-medium uppercase">
              <span className="rounded-sm border border-border bg-background px-2.5 py-1 text-foreground">
                {ORDER_STATUS_LABELS[result.orderStatus]}
              </span>
              <span className="rounded-sm border border-border bg-background px-2.5 py-1 text-muted-foreground">
                Payment: {PAYMENT_STATUS_LABELS[result.paymentStatus]}
              </span>
            </div>
          </div>

          <div className="py-6">
            <OrderTimeline status={result.orderStatus} />
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 text-xs sm:grid-cols-3">
            <div>
              <p className="font-medium tracking-[0.1em] text-muted-foreground uppercase">
                Courier
              </p>
              <p className="mt-1 text-foreground">{result.courierName ?? "Assigned on dispatch"}</p>
            </div>
            <div>
              <p className="font-medium tracking-[0.1em] text-muted-foreground uppercase">
                Tracking AWB
              </p>
              <p className="mt-1 text-foreground tabular-nums">
                {result.trackingNumber ?? "Pending pickup"}
              </p>
            </div>
            <div>
              <p className="font-medium tracking-[0.1em] text-muted-foreground uppercase">
                Total Value
              </p>
              <p className="mt-1 text-foreground tabular-nums">
                {formatShortInrFromPaise(result.totalPaise)}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
