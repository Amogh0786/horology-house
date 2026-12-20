-- Phase 3: Atomic stock lock, refund tracking, restock idempotency, and COD OTP attempt cap.
ALTER TABLE "orders"
  ADD COLUMN "razorpay_refund_id" TEXT,
  ADD COLUMN "refunded_amount_paise" INTEGER,
  ADD COLUMN "refunded_at" TIMESTAMPTZ(3),
  ADD COLUMN "stock_decremented_at" TIMESTAMPTZ(3),
  ADD COLUMN "stock_restored_at" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX "orders_razorpay_refund_id_key" ON "orders"("razorpay_refund_id");

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_refunded_amount_bounds_chk"
  CHECK (
    "refunded_amount_paise" IS NULL
    OR ("refunded_amount_paise" > 0 AND "refunded_amount_paise" <= "total_paise")
  );

ALTER TABLE "otp_verifications"
  ALTER COLUMN "max_attempts" SET DEFAULT 3;
