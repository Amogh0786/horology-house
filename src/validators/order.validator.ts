import { z } from "zod";

export const orderNumberParamSchema = z
  .object({
    orderNumber: z
      .string()
      .trim()
      .min(4)
      .max(40)
      .regex(/^[A-Z0-9-]+$/i, "Invalid order number format."),
  })
  .strict();

export const orderIdOrNumberParamSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(4)
      .max(40)
      .regex(/^[A-Z0-9-]+$/i, "Invalid order identifier format."),
  })
  .strict();

export const trackOrderLookupSchema = z
  .object({
    orderNumber: z
      .string()
      .trim()
      .toUpperCase()
      .min(4, "Enter a valid order number.")
      .max(40)
      .regex(/^[A-Z0-9-]+$/, "Invalid order number format."),
    email: z.email("Enter a valid email address.").trim().toLowerCase(),
  })
  .strict();

export const shippingAddressSnapshotSchema = z
  .object({
    fullName: z.string(),
    phone: z.string().optional(),
    line1: z.string(),
    line2: z.string().nullable().optional(),
    landmark: z.string().nullable().optional(),
    city: z.string(),
    state: z.string(),
    postalCode: z.string(),
    countryCode: z.string().default("IN"),
  })
  .passthrough();

export type ShippingAddressSnapshot = z.infer<typeof shippingAddressSnapshotSchema>;
