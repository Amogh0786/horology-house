import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { loginWithPassword } from "@/services/auth.service";
import { loginSchema } from "@/validators/auth.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/auth/login", async ({ requestId, setUserId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("auth_api", `ip:${ip}:login`);

      const body: unknown = await request.json();
      const { email, password } = loginSchema.parse(body);

      await assertRateLimit("auth_login", `email:${email}`);

      const user = await loginWithPassword(email, password);
      setUserId(user.id);

      return NextResponse.json(
        { user },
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
      return handleApiError(error, { requestId, context: "POST /api/auth/login" });
    }
  });
}
