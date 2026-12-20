"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ORDER_STATUS_LABELS, formatShortInrFromPaise } from "@/lib/catalog";
import { getAllowedNextOrderStatuses } from "@/lib/order-state";
import type { AdminOrderDto } from "@/services/admin.service";

export function AdminOrderDetailActions({ initialOrder }: { initialOrder: AdminOrderDto }) {
  const router = useRouter();
  const [order, setOrder] = useState<AdminOrderDto>(initialOrder);

  const nextStatuses = getAllowedNextOrderStatuses(order.orderStatus);
  const [targetStatus, setTargetStatus] = useState<string>(order.orderStatus);
  const [courierName, setCourierName] = useState(order.courierName ?? "");
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [notes, setNotes] = useState(order.notes ?? "");

  const [refundOpen, setRefundOpen] = useState(false);
  const [refundRupees, setRefundRupees] = useState(Math.round(order.totalPaise / 100).toString());
  const [refundReason, setRefundReason] = useState("");

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const canMarkCodPaid =
    order.paymentMethod === "COD" &&
    order.orderStatus === "DELIVERED" &&
    order.paymentStatus === "UNPAID";

  const canIssueRefund =
    order.paymentMethod === "ONLINE" &&
    order.paymentStatus === "PAID" &&
    Boolean(order.razorpayPaymentId);

  async function handleUpdateStatus(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderStatus: targetStatus,
          courierName: courierName.trim() || null,
          trackingNumber: trackingNumber.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        order?: AdminOrderDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.order) {
        setFeedback({ type: "err", text: json.error?.message ?? "Failed to update order status." });
        return;
      }
      setOrder(json.order);
      setTargetStatus(json.order.orderStatus);
      setFeedback({
        type: "ok",
        text: `Order updated to ${ORDER_STATUS_LABELS[json.order.orderStatus]}.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: "Network error while updating order." });
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkCodPaid() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/mark-cod-paid`, { method: "POST" });
      const json = (await res.json()) as {
        order?: AdminOrderDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.order) {
        setFeedback({ type: "err", text: json.error?.message ?? "Could not mark COD paid." });
        return;
      }
      setOrder(json.order);
      setFeedback({ type: "ok", text: "COD payment recorded as PAID." });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: "Network error while recording COD payment." });
    } finally {
      setBusy(false);
    }
  }

  async function handleRefund(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const amountPaise = Math.round(Number(refundRupees) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0 || amountPaise > order.totalPaise) {
      setFeedback({
        type: "err",
        text: `Refund amount must be between ₹1 and ${formatShortInrFromPaise(order.totalPaise)}.`,
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountPaise,
          reason: refundReason.trim(),
        }),
      });
      const json = (await res.json()) as {
        order?: AdminOrderDto;
        error?: { message?: string };
      };
      if (!res.ok || !json.order) {
        setFeedback({ type: "err", text: json.error?.message ?? "Razorpay refund failed." });
        return;
      }
      setOrder(json.order);
      setRefundOpen(false);
      setRefundReason("");
      setFeedback({
        type: "ok",
        text: `Refund initiated (${formatShortInrFromPaise(amountPaise)}).`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: "Network error while initiating refund." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`rounded-sm border px-4 py-3 text-xs ${
            feedback.type === "err"
              ? "border-foreground/30 bg-muted text-foreground"
              : "border-accent/60 bg-card text-foreground"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Fulfillment Stage Update */}
      <form
        onSubmit={(e) => void handleUpdateStatus(e)}
        className="rounded-sm border border-border bg-card p-6"
      >
        <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Fulfillment &amp; Courier Tracking
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Order Stage
            </label>
            <select
              value={targetStatus}
              onChange={(e) => setTargetStatus(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-xs focus:border-foreground focus:outline-none"
            >
              <option value={order.orderStatus}>
                {ORDER_STATUS_LABELS[order.orderStatus]} (Current)
              </option>
              {nextStatuses.map((status) => (
                <option key={status} value={status}>
                  {ORDER_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Courier Partner
            </label>
            <input
              value={courierName}
              onChange={(e) => setCourierName(e.target.value)}
              placeholder="Blue Dart Insured"
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-xs focus:border-foreground focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Tracking Number (AWB)
            </label>
            <input
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="BD-IN-..."
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-xs tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Internal Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2 text-xs focus:border-foreground focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={busy}>
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Update Fulfillment
          </Button>
          {targetStatus === "CANCELLED" && order.stockDecrementedAt && !order.stockRestoredAt && (
            <p className="text-[11px] text-muted-foreground">
              Cancelling will atomically restore reserved stock quantities.
            </p>
          )}
        </div>
      </form>

      {/* Payment Settlement & Refunds */}
      <section className="rounded-sm border border-border bg-card p-6">
        <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Payment Settlement Actions
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {canMarkCodPaid && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void handleMarkCodPaid()}
            >
              Mark COD as PAID ({formatShortInrFromPaise(order.totalPaise)})
            </Button>
          )}

          {order.paymentMethod === "COD" && order.paymentStatus === "UNPAID" && !canMarkCodPaid && (
            <p className="text-xs text-muted-foreground">
              COD orders can be marked PAID only after the order stage reaches DELIVERED.
            </p>
          )}

          {canIssueRefund && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setRefundOpen((open) => !open)}
            >
              Issue Razorpay Refund
            </Button>
          )}

          {order.razorpayRefundId && (
            <p className="text-xs text-muted-foreground tabular-nums">
              Refund ID: {order.razorpayRefundId} (
              {order.refundedAmountPaise ? formatShortInrFromPaise(order.refundedAmountPaise) : "—"}
              )
            </p>
          )}
        </div>

        {refundOpen && canIssueRefund && (
          <form
            onSubmit={(e) => void handleRefund(e)}
            className="mt-4 grid grid-cols-1 gap-4 rounded-sm border border-border bg-background p-4 sm:grid-cols-3"
          >
            <div>
              <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                Refund Amount (&#8377;)
              </label>
              <input
                type="number"
                min={1}
                max={Math.round(order.totalPaise / 100)}
                required
                value={refundRupees}
                onChange={(e) => setRefundRupees(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-sm border border-border bg-card px-3 text-xs tabular-nums focus:border-foreground focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                Refund Reason
              </label>
              <input
                type="text"
                minLength={4}
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Customer cancellation / return inspection passed"
                className="mt-1.5 h-9 w-full rounded-sm border border-border bg-card px-3 text-xs focus:border-foreground focus:outline-none"
              />
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <Button type="submit" size="sm" disabled={busy}>
                Confirm Razorpay Refund
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setRefundOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
