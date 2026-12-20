import { z } from "zod";

export const addCartItemSchema = z
  .object({
    watchId: z.uuid("Invalid watch identifier."),
    quantity: z.number().int().min(1).max(5).default(1),
  })
  .strict();

export const updateCartItemSchema = z
  .object({
    quantity: z.number().int().min(1).max(5),
  })
  .strict();

export const cartItemIdParamSchema = z
  .object({
    itemId: z.uuid("Invalid cart item identifier."),
  })
  .strict();
