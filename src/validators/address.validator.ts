import { z } from "zod";
import { sanitizePlainText } from "@/lib/sanitize";

const cleanText = (max: number, message?: string) =>
  z
    .string()
    .max(max + 200)
    .transform(sanitizePlainText)
    .pipe(z.string().max(max, message));

const cleanRequiredText = (min: number, max: number, minMessage: string) =>
  z
    .string()
    .max(max + 200)
    .transform(sanitizePlainText)
    .pipe(z.string().min(min, minMessage).max(max));

export const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(?:\+91|91|0)?[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.");

export const indianPostalCodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit Indian pincode.");

export const addressInputSchema = z
  .object({
    label: cleanText(40).optional(),
    fullName: cleanRequiredText(2, 120, "Enter the recipient's full name."),
    phone: indianPhoneSchema,
    line1: cleanRequiredText(4, 200, "Enter street address or building."),
    line2: cleanText(200).optional(),
    landmark: cleanText(120).optional(),
    city: cleanRequiredText(2, 80, "Enter city."),
    state: cleanRequiredText(2, 80, "Enter state."),
    postalCode: indianPostalCodeSchema,
    isDefault: z.boolean().optional(),
  })
  .strict();

export type AddressInput = z.infer<typeof addressInputSchema>;
