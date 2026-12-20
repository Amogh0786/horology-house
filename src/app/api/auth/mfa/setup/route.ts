import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { initiateAdminMfaEnrollment } from "@/services/auth.service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/auth/mfa/setup", async ({ requestId, setUserId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("auth_api", `ip:${ip}:mfa_setup`);
      const user = await requireAuth();
      setUserId(user.userId);

      const enrollment = await initiateAdminMfaEnrollment();
      return NextResponse.json(enrollment, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
          ...buildRateLimitHeaders(rl),
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/auth/mfa/setup" });
    }
  });
}
