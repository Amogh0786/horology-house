-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('AUTOMATIC', 'MANUAL_WIND', 'QUARTZ', 'SOLAR', 'SPRING_DRIVE');

-- CreateEnum
CREATE TYPE "StrapMaterial" AS ENUM ('STAINLESS_STEEL', 'LEATHER', 'RUBBER', 'TITANIUM', 'GOLD', 'FABRIC', 'CERAMIC');

-- CreateEnum
CREATE TYPE "WatchGender" AS ENUM ('MENS', 'WOMENS', 'UNISEX');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('ONLINE', 'COD');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUND_INITIATED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentEventSource" AS ENUM ('RAZORPAY_WEBHOOK', 'RAZORPAY_VERIFY', 'COD_SYSTEM', 'ADMIN_MANUAL');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('COD_CONFIRMATION');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "phone" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "mfa_secret_encrypted" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "watches" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "reference_number" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "movement" "MovementType" NOT NULL,
    "caliber" TEXT,
    "power_reserve_hours" INTEGER,
    "case_size_mm" DECIMAL(4,1) NOT NULL,
    "case_material" TEXT,
    "strap_material" "StrapMaterial" NOT NULL,
    "crystal_type" TEXT,
    "dial_color" TEXT,
    "water_resistance_m" INTEGER NOT NULL,
    "gender" "WatchGender" NOT NULL,
    "mrp_paise" INTEGER NOT NULL,
    "selling_price_paise" INTEGER NOT NULL,
    "stock_qty" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "watches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "watch_images" (
    "id" UUID NOT NULL,
    "watch_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "alt_text" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watch_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "addresses" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" TEXT,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "landmark" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "postal_code" TEXT NOT NULL,
    "country_code" CHAR(2) NOT NULL DEFAULT 'IN',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "carts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" UUID NOT NULL,
    "cart_id" UUID NOT NULL,
    "watch_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "order_number" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "order_status" "OrderStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "payment_method" "PaymentMethod" NOT NULL,
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "subtotal_paise" INTEGER NOT NULL,
    "shipping_paise" INTEGER NOT NULL,
    "tax_paise" INTEGER NOT NULL,
    "total_paise" INTEGER NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "razorpay_order_id" TEXT,
    "razorpay_payment_id" TEXT,
    "tracking_number" TEXT,
    "courier_name" TEXT,
    "shipping_address_snapshot" JSONB NOT NULL,
    "cod_otp_verified_at" TIMESTAMPTZ(3),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "watch_id" UUID NOT NULL,
    "watch_title_snapshot" TEXT NOT NULL,
    "sku_snapshot" TEXT NOT NULL,
    "unit_price_paise" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "source" "PaymentEventSource" NOT NULL,
    "event_type" TEXT NOT NULL,
    "provider_event_id" TEXT,
    "previous_payment_status" "PaymentStatus",
    "new_payment_status" "PaymentStatus",
    "amount_paise" INTEGER,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_verifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "order_id" UUID,
    "phone" TEXT NOT NULL,
    "purpose" "OtpPurpose" NOT NULL DEFAULT 'COD_CONFIRMATION',
    "otp_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE INDEX "users_phone_idx" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "watches_slug_key" ON "watches"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "watches_sku_key" ON "watches"("sku");

-- CreateIndex
CREATE INDEX "watches_brand_is_active_idx" ON "watches"("brand", "is_active");

-- CreateIndex
CREATE INDEX "watches_movement_is_active_idx" ON "watches"("movement", "is_active");

-- CreateIndex
CREATE INDEX "watches_strap_material_is_active_idx" ON "watches"("strap_material", "is_active");

-- CreateIndex
CREATE INDEX "watches_gender_is_active_idx" ON "watches"("gender", "is_active");

-- CreateIndex
CREATE INDEX "watches_is_active_selling_price_paise_idx" ON "watches"("is_active", "selling_price_paise");

-- CreateIndex
CREATE INDEX "watches_case_size_mm_idx" ON "watches"("case_size_mm");

-- CreateIndex
CREATE INDEX "watches_water_resistance_m_idx" ON "watches"("water_resistance_m");

-- CreateIndex
CREATE INDEX "watches_reference_number_idx" ON "watches"("reference_number");

-- CreateIndex
CREATE INDEX "watch_images_watch_id_is_primary_idx" ON "watch_images"("watch_id", "is_primary");

-- CreateIndex
CREATE UNIQUE INDEX "watch_images_watch_id_sort_order_key" ON "watch_images"("watch_id", "sort_order");

-- CreateIndex
CREATE INDEX "addresses_user_id_is_default_idx" ON "addresses"("user_id", "is_default");

-- CreateIndex
CREATE UNIQUE INDEX "carts_user_id_key" ON "carts"("user_id");

-- CreateIndex
CREATE INDEX "cart_items_watch_id_idx" ON "cart_items"("watch_id");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_cart_id_watch_id_key" ON "cart_items"("cart_id", "watch_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");

-- CreateIndex
CREATE UNIQUE INDEX "orders_idempotency_key_key" ON "orders"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "orders_razorpay_order_id_key" ON "orders"("razorpay_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_razorpay_payment_id_key" ON "orders"("razorpay_payment_id");

-- CreateIndex
CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_order_status_created_at_idx" ON "orders"("order_status", "created_at");

-- CreateIndex
CREATE INDEX "orders_payment_status_created_at_idx" ON "orders"("payment_status", "created_at");

-- CreateIndex
CREATE INDEX "orders_payment_method_idx" ON "orders"("payment_method");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "order_items_watch_id_idx" ON "order_items"("watch_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_order_id_watch_id_key" ON "order_items"("order_id", "watch_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_events_provider_event_id_key" ON "payment_events"("provider_event_id");

-- CreateIndex
CREATE INDEX "payment_events_order_id_created_at_idx" ON "payment_events"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_events_event_type_idx" ON "payment_events"("event_type");

-- CreateIndex
CREATE INDEX "payment_events_source_idx" ON "payment_events"("source");

-- CreateIndex
CREATE INDEX "otp_verifications_user_id_purpose_expires_at_idx" ON "otp_verifications"("user_id", "purpose", "expires_at");

-- CreateIndex
CREATE INDEX "otp_verifications_phone_purpose_created_at_idx" ON "otp_verifications"("phone", "purpose", "created_at");

-- CreateIndex
CREATE INDEX "otp_verifications_order_id_idx" ON "otp_verifications"("order_id");

-- AddForeignKey
ALTER TABLE "watch_images" ADD CONSTRAINT "watch_images_watch_id_fkey" FOREIGN KEY ("watch_id") REFERENCES "watches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_watch_id_fkey" FOREIGN KEY ("watch_id") REFERENCES "watches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_watch_id_fkey" FOREIGN KEY ("watch_id") REFERENCES "watches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_verifications" ADD CONSTRAINT "otp_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_verifications" ADD CONSTRAINT "otp_verifications_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Defense-in-depth CHECK constraints (static DDL, zero interpolation)
ALTER TABLE "watches"
  ADD CONSTRAINT "watches_mrp_paise_positive_chk" CHECK ("mrp_paise" > 0),
  ADD CONSTRAINT "watches_selling_price_paise_positive_chk" CHECK ("selling_price_paise" > 0),
  ADD CONSTRAINT "watches_selling_lte_mrp_chk" CHECK ("selling_price_paise" <= "mrp_paise"),
  ADD CONSTRAINT "watches_stock_qty_non_negative_chk" CHECK ("stock_qty" >= 0),
  ADD CONSTRAINT "watches_water_resistance_non_negative_chk" CHECK ("water_resistance_m" >= 0),
  ADD CONSTRAINT "watches_case_size_mm_positive_chk" CHECK ("case_size_mm" > 0);

ALTER TABLE "cart_items"
  ADD CONSTRAINT "cart_items_quantity_positive_chk" CHECK ("quantity" > 0);

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_subtotal_non_negative_chk" CHECK ("subtotal_paise" >= 0),
  ADD CONSTRAINT "orders_shipping_non_negative_chk" CHECK ("shipping_paise" >= 0),
  ADD CONSTRAINT "orders_tax_non_negative_chk" CHECK ("tax_paise" >= 0),
  ADD CONSTRAINT "orders_total_equation_chk" CHECK ("total_paise" = "subtotal_paise" + "shipping_paise" + "tax_paise");

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_unit_price_positive_chk" CHECK ("unit_price_paise" > 0),
  ADD CONSTRAINT "order_items_quantity_positive_chk" CHECK ("quantity" > 0);

ALTER TABLE "otp_verifications"
  ADD CONSTRAINT "otp_verifications_attempt_count_non_negative_chk" CHECK ("attempt_count" >= 0),
  ADD CONSTRAINT "otp_verifications_max_attempts_positive_chk" CHECK ("max_attempts" > 0);


