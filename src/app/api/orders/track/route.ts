import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { lookupOrderForTracking } from "@/services/order.service";
import { trackOrderLookupSchema } from "@/validators/order.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/orders/track", async ({ requestId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("order_track", `ip:${ip}`);

      const body: unknown = await request.json();
      const { orderNumber, email } = trackOrderLookupSchema.parse(body);
      const order = await lookupOrderForTracking(orderNumber, email);

      return NextResponse.json(
        { order },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
            ...buildRateLimitHeaders(rl),
          },
        },
      );
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/orders/track" });
    }
  });
}
