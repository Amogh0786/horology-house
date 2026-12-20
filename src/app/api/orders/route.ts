import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { listCustomerOrders } from "@/services/order.service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/orders", async ({ requestId, setUserId }) => {
    try {
      const user = await requireAuth();
      setUserId(user.userId);
      const orders = await listCustomerOrders(user.userId);
      return NextResponse.json(
        { orders },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
          },
        },
      );
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/orders" });
    }
  });
}
