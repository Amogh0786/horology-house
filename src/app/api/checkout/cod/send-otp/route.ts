import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { sendCodVerificationOtp } from "@/services/checkout.service";
import { codSendOtpSchema } from "@/validators/checkout.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(
    request,
    "POST /api/checkout/cod/send-otp",
    async ({ requestId, setUserId }) => {
      try {
        const ip = extractClientIp(request.headers);
        const rl = await assertRateLimit("cod_send_otp", `ip:${ip}`);

        const user = await requireAuth();
        setUserId(user.userId);
        await assertRateLimit("checkout_payment", `ip:${ip}:user:${user.userId}`);

        const body: unknown = await request.json();
        const { phone } = codSendOtpSchema.parse(body);
        await assertRateLimit("cod_send_otp", `phone:${phone.replace(/\D/g, "").slice(-10)}`);

        const result = await sendCodVerificationOtp({
          userId: user.userId,
          phone,
        });

        return NextResponse.json(result, {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
            ...buildRateLimitHeaders(rl),
          },
        });
      } catch (error) {
        return handleApiError(error, { requestId, context: "POST /api/checkout/cod/send-otp" });
      }
    },
  );
}
