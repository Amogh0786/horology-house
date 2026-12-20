import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { getCart } from "@/services/cart.service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/cart", async ({ requestId }) => {
    try {
      const cart = await getCart();
      return NextResponse.json(cart, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/cart" });
    }
  });
}
