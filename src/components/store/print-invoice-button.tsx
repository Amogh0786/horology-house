"use client";

import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatShortInrFromPaise,
} from "@/lib/catalog";
import { getStorePublicConfig, type StorePublicConfig } from "@/lib/store-config";
import type { OrderDto } from "@/services/order.service";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildStandaloneInvoiceHtml(order: OrderDto, store: StorePublicConfig): string {
  const issuedDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const halfTaxPaise = Math.round(order.taxPaise / 2);
  const otherHalfTaxPaise = order.taxPaise - halfTaxPaise;

  const rowsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td>
          <strong>${escapeHtml(item.watchTitleSnapshot)}</strong><br />
          <span class="muted">SKU: ${escapeHtml(item.skuSnapshot)} &middot; HSN: 9101</span>
        </td>
        <td class="num">${item.quantity}</td>
        <td class="num">${escapeHtml(formatShortInrFromPaise(item.unitPricePaise))}</td>
        <td class="num">${escapeHtml(formatShortInrFromPaise(item.lineTotalPaise))}</td>
      </tr>`,
    )
    .join("");

  const addr = order.shippingAddress;
  const addressLines = [
    addr.fullName,
    addr.line1,
    addr.line2 ?? "",
    [addr.city, addr.state, addr.postalCode].filter(Boolean).join(", "),
    addr.countryCode,
  ]
    .filter(Boolean)
    .map((line) => escapeHtml(line))
    .join("<br />");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tax Invoice ${escapeHtml(order.orderNumber)} — ${escapeHtml(store.storeName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111111; background: #ffffff; margin: 0; padding: 32px; line-height: 1.5; }
    .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #e6e3dc; padding: 36px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e6e3dc; padding-bottom: 20px; }
    .brand { font-family: Georgia, serif; font-size: 20px; letter-spacing: 0.14em; text-transform: uppercase; margin: 0; }
    .muted { color: #5c5b57; font-size: 12px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin: 24px 0; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th, td { border-bottom: 1px solid #e6e3dc; padding: 12px 8px; text-align: left; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #5c5b57; background: #f8f7f4; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .totals { width: 300px; margin-left: auto; margin-top: 20px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .totals .grand { border-top: 1px solid #111111; margin-top: 8px; padding-top: 10px; font-weight: 600; font-size: 15px; }
    .footer { margin-top: 32px; border-top: 1px solid #e6e3dc; padding-top: 14px; font-size: 11px; color: #5c5b57; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <p class="brand">${escapeHtml(store.storeName)}</p>
        <p class="muted">${escapeHtml(store.legalAddress)}${store.gstin ? `<br />GSTIN: ${escapeHtml(store.gstin)}` : ""}</p>
      </div>
      <div style="text-align:right">
        <p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#5c5b57;">Tax Invoice</p>
        <p style="margin:4px 0 0;font-weight:600;font-variant-numeric:tabular-nums;">${escapeHtml(order.orderNumber)}</p>
        <p class="muted" style="margin:2px 0 0;">Issued ${escapeHtml(issuedDate)}</p>
      </div>
    </div>
    <div class="grid">
      <div>
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#5c5b57;">Bill &amp; Ship To</p>
        <p style="margin:0;">${addressLines}</p>
      </div>
      <div>
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#5c5b57;">Payment &amp; Dispatch</p>
        <p style="margin:0;">Method: ${escapeHtml(PAYMENT_METHOD_LABELS[order.paymentMethod])}<br />
        Status: ${escapeHtml(PAYMENT_STATUS_LABELS[order.paymentStatus])}<br />
        ${order.courierName ? `Courier: ${escapeHtml(order.courierName)}<br />` : ""}
        ${order.trackingNumber ? `AWB: ${escapeHtml(order.trackingNumber)}` : ""}</p>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">Qty</th>
          <th class="num">Unit Price (Incl. GST)</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="totals">
      <div><span class="muted">Taxable Value (Ex-GST)</span><span class="num">${escapeHtml(formatShortInrFromPaise(order.subtotalPaise))}</span></div>
      <div><span class="muted">CGST (9%)</span><span class="num">${escapeHtml(formatShortInrFromPaise(halfTaxPaise))}</span></div>
      <div><span class="muted">SGST (9%)</span><span class="num">${escapeHtml(formatShortInrFromPaise(otherHalfTaxPaise))}</span></div>
      <div><span class="muted">Insured Shipping</span><span class="num">${order.shippingPaise === 0 ? "Complimentary" : escapeHtml(formatShortInrFromPaise(order.shippingPaise))}</span></div>
      <div class="grand"><span>Total (INR)</span><span class="num">${escapeHtml(formatShortInrFromPaise(order.totalPaise))}</span></div>
    </div>
    <div class="footer">
      Computer-generated tax invoice. Original stamped manufacturer warranty card accompanies the timepiece.
    </div>
  </div>
</body>
</html>`;
}

export function PrintInvoiceButton({
  order,
  storeConfig,
}: {
  order: OrderDto;
  storeConfig?: StorePublicConfig;
}) {
  const resolvedStore = storeConfig ?? getStorePublicConfig();

  function handleDownload() {
    const html = buildStandaloneInvoiceHtml(order, resolvedStore);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    const safePrefix = resolvedStore.storeName.replace(/[^A-Za-z0-9]+/g, "-");
    anchor.download = `${safePrefix}-Invoice-${order.orderNumber}.html`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="no-print flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => window.print()}>
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        Print / Save PDF
      </Button>
      <Button size="sm" onClick={handleDownload}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Download HTML Invoice
      </Button>
    </div>
  );
}
