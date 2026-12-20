import { z } from "zod";
import { sanitizeMultilineText } from "@/lib/sanitize";
import { addressInputSchema, indianPhoneSchema } from "@/validators/address.validator";

const sanitizedNotesSchema = z
  .string()
  .max(600)
  .transform(sanitizeMultilineText)
  .pipe(z.string().max(400))
  .optional();

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(16, "Idempotency-Key header must be at least 16 characters.")
  .max(128, "Idempotency-Key header must be at most 128 characters.")
  .regex(/^[A-Za-z0-9_-]+$/, "Idempotency-Key must contain only alphanumeric, '_' or '-' chars.");

const shippingTargetSchema = z
  .object({
    addressId: z.uuid().optional(),
    address: addressInputSchema.optional(),
    notes: sanitizedNotesSchema,
  })
  .strict()
  .refine((val) => Boolean(val.addressId) || Boolean(val.address), {
    message: "Select a saved address or enter a shipping address.",
    path: ["address"],
  });

export const onlineCheckoutSchema = shippingTargetSchema;

export const verifyRazorpayPaymentSchema = z
  .object({
    razorpayOrderId: z.string().trim().min(5).max(100),
    razorpayPaymentId: z.string().trim().min(5).max(100),
    razorpaySignature: z.string().trim().min(16).max(256),
  })
  .strict();

export const codSendOtpSchema = z
  .object({
    phone: indianPhoneSchema,
  })
  .strict();

export const codVerifyOtpSchema = z
  .object({
    phone: indianPhoneSchema,
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit OTP sent to your mobile number."),
  })
  .strict();

export const codPlaceOrderSchema = z
  .object({
    addressId: z.uuid().optional(),
    address: addressInputSchema.optional(),
    notes: sanitizedNotesSchema,
    codVerificationToken: z.string().trim().min(16).max(2048),
  })
  .strict()
  .refine((val) => Boolean(val.addressId) || Boolean(val.address), {
    message: "Select a saved address or enter a shipping address.",
    path: ["address"],
  });

// Razorpay webhook envelopes carry extra provider metadata we don't reject,
// while strictly validating the fields we trust inside our handler.
export const razorpayWebhookEnvelopeSchema = z
  .object({
    entity: z.string().optional(),
    event: z.string().min(1),
    payload: z
      .object({
        payment: z
          .object({
            entity: z
              .object({
                id: z.string().min(1),
                order_id: z.string().min(1).optional().nullable(),
                amount: z.number().int().positive(),
                currency: z.string().min(3),
                status: z.string().optional(),
                method: z.string().optional(),
                error_code: z.string().optional().nullable(),
                error_description: z.string().optional().nullable(),
              })
              .passthrough(),
          })
          .optional(),
        refund: z
          .object({
            entity: z
              .object({
                id: z.string().min(1),
                payment_id: z.string().min(1),
                amount: z.number().int().positive(),
                currency: z.string().optional(),
                status: z.string().optional(),
              })
              .passthrough(),
          })
          .optional(),
      })
      .passthrough(),
  })
  .passthrough();

export type OnlineCheckoutInput = z.infer<typeof onlineCheckoutSchema>;
export type VerifyRazorpayPaymentInput = z.infer<typeof verifyRazorpayPaymentSchema>;
export type CodSendOtpInput = z.infer<typeof codSendOtpSchema>;
export type CodVerifyOtpInput = z.infer<typeof codVerifyOtpSchema>;
export type CodPlaceOrderInput = z.infer<typeof codPlaceOrderSchema>;
export type RazorpayWebhookEnvelope = z.infer<typeof razorpayWebhookEnvelopeSchema>;
