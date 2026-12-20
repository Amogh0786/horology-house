import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { removeCartItem, updateCartItemQuantity } from "@/services/cart.service";
import { cartItemIdParamSchema, updateCartItemSchema } from "@/validators/cart.validator";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> },
) {
  return withApiLogging(request, "PATCH /api/cart/items/[itemId]", async ({ requestId }) => {
    try {
      const params = await context.params;
      const { itemId } = cartItemIdParamSchema.parse(params);
      const body: unknown = await request.json();
      const { quantity } = updateCartItemSchema.parse(body);
      const cart = await updateCartItemQuantity(itemId, quantity);

      return NextResponse.json(cart, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "PATCH /api/cart/items/[itemId]" });
    }
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> },
) {
  return withApiLogging(request, "DELETE /api/cart/items/[itemId]", async ({ requestId }) => {
    try {
      const params = await context.params;
      const { itemId } = cartItemIdParamSchema.parse(params);
      const cart = await removeCartItem(itemId);

      return NextResponse.json(cart, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "DELETE /api/cart/items/[itemId]" });
    }
  });
}
