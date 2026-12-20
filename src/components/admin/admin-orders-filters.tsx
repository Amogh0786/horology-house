"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/catalog";

export function AdminOrdersFilters({
  currentQ,
  currentMethod,
  currentOrderStatus,
  currentPaymentStatus,
}: {
  currentQ: string;
  currentMethod: string;
  currentOrderStatus: string;
  currentPaymentStatus: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState(currentQ);
  const [paymentMethod, setPaymentMethod] = useState(currentMethod);
  const [orderStatus, setOrderStatus] = useState(currentOrderStatus);
  const [paymentStatus, setPaymentStatus] = useState(currentPaymentStatus);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (paymentMethod) params.set("paymentMethod", paymentMethod);
    if (orderStatus) params.set("orderStatus", orderStatus);
    if (paymentStatus) params.set("paymentStatus", paymentStatus);
    const qs = params.toString();
    router.push(qs ? `/admin/orders?${qs}` : "/admin/orders");
  }

  function handleReset() {
    setQ("");
    setPaymentMethod("");
    setOrderStatus("");
    setPaymentStatus("");
    router.push("/admin/orders");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-3 rounded-sm border border-border bg-card p-4"
    >
      <div className="min-w-[180px] flex-1">
        <label
          htmlFor="ord-q"
          className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
        >
          Search
        </label>
        <input
          id="ord-q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Order #, email, tracking..."
          className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs focus:border-foreground focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="ord-method"
          className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
        >
          Payment Mode
        </label>
        <select
          id="ord-method"
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs focus:border-foreground focus:outline-none"
        >
          <option value="">All Modes</option>
          <option value="ONLINE">ONLINE</option>
          <option value="COD">COD</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="ord-status"
          className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
        >
          Order Status
        </label>
        <select
          id="ord-status"
          value={orderStatus}
          onChange={(e) => setOrderStatus(e.target.value)}
          className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs focus:border-foreground focus:outline-none"
        >
          <option value="">All Stages</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="ord-pay-status"
          className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
        >
          Payment Status
        </label>
        <select
          id="ord-pay-status"
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value)}
          className="mt-1 h-9 rounded-sm border border-border bg-background px-3 text-xs focus:border-foreground focus:outline-none"
        >
          <option value="">All Payment States</option>
          {Object.entries(PAYMENT_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <Button type="submit" size="sm" variant="outline">
        Apply
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={handleReset}>
        Reset
      </Button>
    </form>
  );
}
