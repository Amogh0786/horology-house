import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { initiateRazorpayOnlineOrder } from "@/services/checkout.service";
import { idempotencyKeySchema, onlineCheckoutSchema } from "@/validators/checkout.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(
    request,
    "POST /api/checkout/razorpay/order",
    async ({ requestId, setUserId }) => {
      try {
        const user = await requireAuth();
        setUserId(user.userId);
        const ip = extractClientIp(request.headers);
        const rl = await assertRateLimit("checkout_payment", `ip:${ip}:user:${user.userId}`);

        const rawIdempotencyKey = request.headers.get("idempotency-key") ?? "";
        const idempotencyKey = idempotencyKeySchema.parse(rawIdempotencyKey);

        const body: unknown = await request.json();
        const input = onlineCheckoutSchema.parse(body);

        const result = await initiateRazorpayOnlineOrder({
          userId: user.userId,
          idempotencyKey,
          input,
        });

        return NextResponse.json(result, {
          status: result.isReplay ? 200 : 201,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
            ...buildRateLimitHeaders(rl),
          },
        });
      } catch (error) {
        return handleApiError(error, { requestId, context: "POST /api/checkout/razorpay/order" });
      }
    },
  );
}
