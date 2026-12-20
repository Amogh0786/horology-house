import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { verifyAdminMfaTotp } from "@/services/auth.service";
import { mfaVerifySchema } from "@/validators/auth.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/auth/mfa/verify", async ({ requestId, setUserId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("auth_api", `ip:${ip}:mfa_verify`);

      const user = await requireAuth();
      setUserId(user.userId);
      await assertRateLimit("auth_mfa_verify", `user:${user.userId}`);

      const body: unknown = await request.json();
      const parsed = mfaVerifySchema.parse(body);
      const result = await verifyAdminMfaTotp(parsed);

      return NextResponse.json(result, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
          ...buildRateLimitHeaders(rl),
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/auth/mfa/verify" });
    }
  });
}
