import { z } from "zod";
import { sanitizePlainText } from "@/lib/sanitize";

export const movementValues = [
  "AUTOMATIC",
  "MANUAL_WIND",
  "QUARTZ",
  "SOLAR",
  "SPRING_DRIVE",
] as const;

export const strapValues = [
  "STAINLESS_STEEL",
  "LEATHER",
  "RUBBER",
  "TITANIUM",
  "GOLD",
  "FABRIC",
  "CERAMIC",
] as const;

export const genderValues = ["MENS", "WOMENS", "UNISEX"] as const;
export const categoryValues = ["dress", "dive", "chronograph", "pilot"] as const;
export const sortValues = ["featured", "price_asc", "price_desc", "newest"] as const;
export const caseSizeBucketValues = ["under-36", "36-39", "40-plus"] as const;

const csvList = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === "") {
      return undefined;
    }
    if (Array.isArray(value)) {
      return value
        .flatMap((entry) => (typeof entry === "string" ? entry.split(",") : []))
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
    if (typeof value === "string") {
      return value
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
    return value;
  }, z.array(itemSchema).max(20).optional());

const optionalPositiveInt = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : value;
}, z.number().int().min(0).max(1000000000).optional());

const optionalMm = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : value;
}, z.number().min(10).max(70).optional());

export const watchListQuerySchema = z
  .object({
    brand: csvList(
      z.string().max(160).transform(sanitizePlainText).pipe(z.string().min(1).max(80)),
    ),
    movement: csvList(z.enum(movementValues)),
    strap: csvList(z.enum(strapValues)),
    gender: csvList(z.enum(genderValues)),
    caseSize: z.enum(caseSizeBucketValues).optional(),
    caseSizeMin: optionalMm,
    caseSizeMax: optionalMm,
    priceMin: optionalPositiveInt,
    priceMax: optionalPositiveInt,
    category: z.enum(categoryValues).optional(),
    q: z
      .string()
      .max(200)
      .transform(sanitizePlainText)
      .pipe(z.string().max(100))
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined)),
    sort: z.enum(sortValues).default("featured"),
    page: z.coerce.number().int().min(1).max(100).default(1),
    pageSize: z.coerce.number().int().min(1).max(48).default(12),
  })
  .strict();

export type WatchListQuery = z.infer<typeof watchListQuerySchema>;

export const watchSearchQuerySchema = z
  .object({
    q: z.string().max(160).transform(sanitizePlainText).pipe(z.string().min(1).max(80)),
  })
  .strict();

export const watchSlugParamSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .regex(/^[a-z0-9-]+$/i, "Invalid watch slug"),
  })
  .strict();

export const shippingEstimateQuerySchema = z
  .object({
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit Indian pincode."),
  })
  .strict();
