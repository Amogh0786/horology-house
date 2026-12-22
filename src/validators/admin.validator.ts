import { z } from "zod";
import { sanitizeMultilineText, sanitizePlainText } from "@/lib/sanitize";

const cleanReq = (min: number, max: number) =>
  z
    .string()
    .max(max + 200)
    .transform(sanitizePlainText)
    .pipe(z.string().min(min).max(max));

const cleanOpt = (max: number) =>
  z
    .string()
    .max(max + 200)
    .transform(sanitizePlainText)
    .pipe(z.string().max(max))
    .optional();

const cleanOptNull = (max: number) =>
  z
    .string()
    .max(max + 200)
    .transform(sanitizePlainText)
    .pipe(z.string().max(max))
    .optional()
    .nullable();

const cleanMultiReq = (min: number, max: number) =>
  z
    .string()
    .max(max + 400)
    .transform(sanitizeMultilineText)
    .pipe(z.string().min(min).max(max));

const cleanMultiOptNull = (max: number) =>
  z
    .string()
    .max(max + 400)
    .transform(sanitizeMultilineText)
    .pipe(z.string().max(max))
    .optional()
    .nullable();

const movementEnum = z.enum(["AUTOMATIC", "MANUAL_WIND", "QUARTZ", "SOLAR", "SPRING_DRIVE"]);
const strapEnum = z.enum([
  "STAINLESS_STEEL",
  "LEATHER",
  "RUBBER",
  "TITANIUM",
  "GOLD",
  "FABRIC",
  "CERAMIC",
]);
const genderEnum = z.enum(["MENS", "WOMENS", "UNISEX"]);
const orderStatusEnum = z.enum([
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
]);
const paymentStatusEnum = z.enum([
  "UNPAID",
  "PENDING",
  "PAID",
  "FAILED",
  "REFUND_INITIATED",
  "REFUNDED",
]);
const paymentMethodEnum = z.enum(["ONLINE", "COD"]);

const safeImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((val) => {
    if (val.startsWith("/images/") || val.startsWith("/uploads/")) {
      return !val.includes("..");
    }
    try {
      const parsed = new URL(val);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Image URL must be an HTTPS URL or local /images/ or /uploads/ asset path.");

export const adminWatchListQuerySchema = z
  .object({
    q: cleanOpt(100),
    brand: cleanOpt(80),
    status: z.enum(["all", "active", "archived"]).default("all"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const adminCreateWatchSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(120)
      .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only."),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(3)
      .max(60)
      .regex(/^[A-Z0-9-]+$/, "SKU must contain uppercase letters, numbers, and hyphens only."),
    referenceNumber: cleanReq(2, 60),
    brand: cleanReq(2, 80),
    name: cleanReq(2, 160),
    description: cleanMultiReq(10, 4000),
    movement: movementEnum,
    caliber: cleanOptNull(100),
    powerReserveHours: z.coerce.number().int().min(0).max(500).optional().nullable(),
    caseSizeMm: z.coerce.number().positive().max(65),
    caseMaterial: cleanOptNull(100),
    strapMaterial: strapEnum,
    crystalType: cleanOptNull(100),
    dialColor: cleanOptNull(80),
    waterResistanceM: z.coerce.number().int().min(0).max(2000),
    gender: genderEnum,
    mrpPaise: z.coerce.number().int().positive().max(2000000000),
    sellingPricePaise: z.coerce.number().int().positive().max(2000000000),
    stockQty: z.coerce.number().int().min(0).max(10000),
    isActive: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    initialImageUrl: safeImageUrlSchema.optional(),
    initialImageAlt: cleanReq(2, 200).optional(),
  })
  .strict()
  .refine((data) => data.sellingPricePaise <= data.mrpPaise, {
    message: "Selling price cannot exceed MRP.",
    path: ["sellingPricePaise"],
  });

export const adminUpdateWatchSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(120)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(3)
      .max(60)
      .regex(/^[A-Z0-9-]+$/)
      .optional(),
    referenceNumber: cleanReq(2, 60).optional(),
    brand: cleanReq(2, 80).optional(),
    name: cleanReq(2, 160).optional(),
    description: cleanMultiReq(10, 4000).optional(),
    movement: movementEnum.optional(),
    caliber: cleanOptNull(100),
    powerReserveHours: z.coerce.number().int().min(0).max(500).optional().nullable(),
    caseSizeMm: z.coerce.number().positive().max(65).optional(),
    caseMaterial: cleanOptNull(100),
    strapMaterial: strapEnum.optional(),
    crystalType: cleanOptNull(100),
    dialColor: cleanOptNull(80),
    waterResistanceM: z.coerce.number().int().min(0).max(2000).optional(),
    gender: genderEnum.optional(),
    mrpPaise: z.coerce.number().int().positive().max(2000000000).optional(),
    sellingPricePaise: z.coerce.number().int().positive().max(2000000000).optional(),
    stockQty: z.coerce.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
  })
  .strict();

export const adminAddWatchImageSchema = z
  .object({
    url: safeImageUrlSchema,
    altText: cleanReq(2, 200),
    isPrimary: z.boolean().default(false),
  })
  .strict();

export const adminUpdateWatchImageSchema = z
  .object({
    altText: cleanReq(2, 200).optional(),
    isPrimary: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(100).optional(),
  })
  .strict();

export const adminOrderListQuerySchema = z
  .object({
    paymentMethod: paymentMethodEnum.optional(),
    orderStatus: orderStatusEnum.optional(),
    paymentStatus: paymentStatusEnum.optional(),
    q: cleanOpt(100),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const adminUpdateOrderStatusSchema = z
  .object({
    orderStatus: orderStatusEnum,
    courierName: cleanOptNull(80),
    trackingNumber: cleanOptNull(80),
    notes: cleanMultiOptNull(500),
  })
  .strict();

export const adminRefundOrderSchema = z
  .object({
    amountPaise: z.coerce.number().int().positive().optional(),
    reason: cleanReq(4, 240),
  })
  .strict();

export const adminCustomerListQuerySchema = z
  .object({
    q: cleanOpt(100),
    role: z.enum(["all", "CUSTOMER", "ADMIN"]).default("all"),
    status: z.enum(["all", "active", "inactive"]).default("all"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const adminInventoryListQuerySchema = z
  .object({
    q: cleanOpt(100),
    brand: cleanOpt(80),
    stockStatus: z.enum(["all", "in_stock", "low_stock", "out_of_stock"]).default("all"),
    status: z.enum(["all", "active", "archived"]).default("active"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export const adminAdjustStockSchema = z
  .object({
    action: z.enum(["IN_STORE_SALE", "RESTOCK", "MANUAL_ADJUSTMENT"]),
    quantity: z.coerce.number().int().min(0).max(10000),
    note: cleanOptNull(240),
  })
  .strict()
  .refine((data) => data.action === "MANUAL_ADJUSTMENT" || data.quantity >= 1, {
    message: "Quantity must be at least 1 for in-store sales and restocks.",
    path: ["quantity"],
  });

export const uuidParamSchema = z.object({ id: z.uuid() }).strict();
export const watchImageParamsSchema = z.object({ id: z.uuid(), imageId: z.uuid() }).strict();

export type AdminCreateWatchInput = z.infer<typeof adminCreateWatchSchema>;
export type AdminUpdateWatchInput = z.infer<typeof adminUpdateWatchSchema>;
export type AdminOrderListQuery = z.infer<typeof adminOrderListQuerySchema>;
export type AdminUpdateOrderStatusInput = z.infer<typeof adminUpdateOrderStatusSchema>;
export type AdminCustomerListQuery = z.infer<typeof adminCustomerListQuerySchema>;
export type AdminInventoryListQuery = z.infer<typeof adminInventoryListQuerySchema>;
export type AdminAdjustStockInput = z.infer<typeof adminAdjustStockSchema>;
export type AdminRefundOrderInput = z.infer<typeof adminRefundOrderSchema>;
