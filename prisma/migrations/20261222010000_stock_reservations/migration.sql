-- CreateEnum
CREATE TYPE "StockReservationStatus" AS ENUM (
  'ACTIVE',
  'CONVERTED',
  'RELEASED',
  'EXPIRED'
);

-- CreateTable
CREATE TABLE "stock_reservations" (
  "id" UUID NOT NULL,
  "watch_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "status" "StockReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_reservations_watch_id_status_expires_at_idx"
  ON "stock_reservations"("watch_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "stock_reservations_order_id_status_idx"
  ON "stock_reservations"("order_id", "status");

-- CreateIndex
CREATE INDEX "stock_reservations_user_id_status_idx"
  ON "stock_reservations"("user_id", "status");

-- CreateIndex
CREATE INDEX "stock_reservations_expires_at_idx"
  ON "stock_reservations"("expires_at");

-- AddForeignKey
ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_watch_id_fkey"
  FOREIGN KEY ("watch_id") REFERENCES "watches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
