import { Check } from "lucide-react";
import { ORDER_STATUS_LABELS, ORDER_TIMELINE_STEPS, type OrderStatusKey } from "@/lib/catalog";

interface OrderTimelineProps {
  status: OrderStatusKey;
}

export function OrderTimeline({ status }: OrderTimelineProps) {
  if (status === "CANCELLED" || status === "RETURNED") {
    return (
      <div className="rounded-sm border border-border bg-muted px-4 py-3 text-xs text-foreground">
        Order status: <span className="font-semibold">{ORDER_STATUS_LABELS[status]}</span>
      </div>
    );
  }

  const activeIdx = ORDER_TIMELINE_STEPS.indexOf(status);

  return (
    <ol aria-label="Order fulfillment timeline" className="grid grid-cols-1 gap-4 sm:grid-cols-5">
      {ORDER_TIMELINE_STEPS.map((step, idx) => {
        const isCompleted = idx < activeIdx || status === "DELIVERED";
        const isCurrent = idx === activeIdx && status !== "DELIVERED";

        return (
          <li key={step} className="flex items-start gap-3 sm:flex-col sm:gap-2">
            <div className="flex w-auto items-center sm:w-full">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border text-[11px] font-medium tabular-nums ${
                  isCompleted
                    ? "border-foreground bg-foreground text-background"
                    : isCurrent
                      ? "border-accent bg-card text-foreground ring-1 ring-accent"
                      : "border-border bg-card text-muted-foreground"
                }`}
              >
                {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
              </span>
              {idx < ORDER_TIMELINE_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`hidden h-px flex-1 sm:block ${
                    idx < activeIdx ? "hh-progress-draw bg-accent" : "bg-border"
                  }`}
                />
              )}
            </div>
            <div>
              <p
                className={`text-xs ${
                  isCompleted || isCurrent ? "font-medium text-foreground" : "text-muted-foreground"
                }`}
              >
                {ORDER_STATUS_LABELS[step]}
              </p>
              {isCurrent && <p className="text-[11px] text-accent-text">Current stage</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
