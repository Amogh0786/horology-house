-- CreateEnum
CREATE TYPE "StockMovementReason" AS ENUM (
  'ONLINE_ORDER',
  'COD_ORDER',
  'ORDER_CANCELLED_RESTOCK',
  'IN_STORE_SALE',
  'RESTOCK',
  'MANUAL_ADJUSTMENT',
  'INITIAL_CATALOG'
);

-- CreateTable
CREATE TABLE "stock_movements" (
  "id" UUID NOT NULL,
  "watch_id" UUID NOT NULL,
  "order_id" UUID,
  "actor_user_id" UUID,
  "reason" "StockMovementReason" NOT NULL,
  "delta_qty" INTEGER NOT NULL,
  "previous_qty" INTEGER NOT NULL,
  "new_qty" INTEGER NOT NULL,
  "note" VARCHAR(240),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_movements_watch_id_created_at_idx" ON "stock_movements"("watch_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_reason_created_at_idx" ON "stock_movements"("reason", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_order_id_idx" ON "stock_movements"("order_id");

-- CreateIndex
CREATE INDEX "stock_movements_created_at_idx" ON "stock_movements"("created_at");

-- AddForeignKey
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_watch_id_fkey"
  FOREIGN KEY ("watch_id") REFERENCES "watches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_actor_user_id_fkey"
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
