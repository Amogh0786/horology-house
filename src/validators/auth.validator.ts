import { z } from "zod";
import { sanitizePlainText } from "@/lib/sanitize";

export const loginSchema = z
  .object({
    email: z.email("Enter a valid email address.").trim().toLowerCase(),
    password: z.string().min(1, "Password is required.").max(200),
  })
  .strict();

export const registerSchema = z
  .object({
    name: z
      .string()
      .max(320)
      .transform(sanitizePlainText)
      .pipe(z.string().min(2, "Enter your full name.").max(120)),
    email: z.email("Enter a valid email address.").trim().toLowerCase(),
    password: z.string().min(10, "Password must be at least 10 characters.").max(200),
    phone: z
      .string()
      .trim()
      .regex(/^(?:\+91|91|0)?[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.")
      .optional(),
  })
  .strict();

export const mfaVerifySchema = z
  .object({
    totpCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
    setupToken: z.string().trim().min(10).max(2048).optional(),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type MfaVerifyInput = z.infer<typeof mfaVerifySchema>;
