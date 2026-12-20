import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { verifyCodVerificationOtp } from "@/services/checkout.service";
import { codVerifyOtpSchema } from "@/validators/checkout.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(
    request,
    "POST /api/checkout/cod/verify-otp",
    async ({ requestId, setUserId }) => {
      try {
        const user = await requireAuth();
        setUserId(user.userId);
        const ip = extractClientIp(request.headers);
        const rl = await assertRateLimit("checkout_payment", `ip:${ip}:user:${user.userId}`);

        const body: unknown = await request.json();
        const { phone, otp } = codVerifyOtpSchema.parse(body);

        await assertRateLimit("cod_verify_otp", `user:${user.userId}`);
        await assertRateLimit("cod_verify_otp", `phone:${phone.replace(/\D/g, "").slice(-10)}`);

        const result = await verifyCodVerificationOtp({
          userId: user.userId,
          phone,
          otp,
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
        return handleApiError(error, { requestId, context: "POST /api/checkout/cod/verify-otp" });
      }
    },
  );
}
