import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { addItemToCart } from "@/services/cart.service";
import { addCartItemSchema } from "@/validators/cart.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/cart/items", async ({ requestId }) => {
    try {
      const body: unknown = await request.json();
      const parsed = addCartItemSchema.parse(body);
      const cart = await addItemToCart(parsed.watchId, parsed.quantity);

      return NextResponse.json(cart, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/cart/items" });
    }
  });
}
