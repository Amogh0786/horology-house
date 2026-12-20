import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { PUBLIC_CATALOG_CACHE_CONTROL, withApiLogging } from "@/lib/request-logger";
import { estimateDeliveryByPincode } from "@/services/shipping.service";
import { shippingEstimateQuerySchema } from "@/validators/watch.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/shipping/estimate", async ({ requestId }) => {
    try {
      const pincode = request.nextUrl.searchParams.get("pincode") ?? "";
      const parsed = shippingEstimateQuerySchema.parse({ pincode });
      const data = estimateDeliveryByPincode(parsed.pincode);

      return NextResponse.json(data, {
        status: 200,
        headers: {
          "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL,
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/shipping/estimate" });
    }
  });
}
