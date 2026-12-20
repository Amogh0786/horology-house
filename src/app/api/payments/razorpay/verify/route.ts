import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { verifyRazorpayClientPayment } from "@/services/checkout.service";
import { verifyRazorpayPaymentSchema } from "@/validators/checkout.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(
    request,
    "POST /api/payments/razorpay/verify",
    async ({ requestId, setUserId }) => {
      try {
        const user = await requireAuth();
        setUserId(user.userId);
        const ip = extractClientIp(request.headers);
        const rl = await assertRateLimit("checkout_payment", `ip:${ip}:user:${user.userId}`);

        const body: unknown = await request.json();
        const input = verifyRazorpayPaymentSchema.parse(body);

        const order = await verifyRazorpayClientPayment({
          userId: user.userId,
          input,
        });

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
        return handleApiError(error, { requestId, context: "POST /api/payments/razorpay/verify" });
      }
    },
  );
}
