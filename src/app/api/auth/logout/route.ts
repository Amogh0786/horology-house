import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { logoutCurrentSession } from "@/services/auth.service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/auth/logout", async ({ requestId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("auth_api", `ip:${ip}:logout`);
      await logoutCurrentSession();
      return NextResponse.json(
        { ok: true },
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
      return handleApiError(error, { requestId, context: "POST /api/auth/logout" });
    }
  });
}
