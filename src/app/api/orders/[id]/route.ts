import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { getCustomerOrderByIdOrNumber } from "@/services/order.service";
import { orderIdOrNumberParamSchema } from "@/validators/order.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(request, "GET /api/orders/[id]", async ({ requestId, setUserId }) => {
    try {
      const user = await requireAuth();
      setUserId(user.userId);
      const params = await context.params;
      const { id } = orderIdOrNumberParamSchema.parse(params);

      // Enforces object-level ownership: order.userId === session.user.id
      const order = await getCustomerOrderByIdOrNumber(id, user.userId);

      return NextResponse.json(
        { order },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
          },
        },
      );
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/orders/[id]" });
    }
  });
}
