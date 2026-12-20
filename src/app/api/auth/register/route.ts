import { NextRequest, NextResponse } from "next/server";
import { BadRequestError, handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";
import { registerCustomerAccount } from "@/services/auth.service";
import { registerSchema } from "@/validators/auth.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/auth/register", async ({ requestId, setUserId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("auth_api", `ip:${ip}`);
      await assertRateLimit("auth_register", `ip:${ip}`);

      const body: unknown = await request.json();
      const parsed = registerSchema.parse(body);
      const user = await registerCustomerAccount(parsed);
      setUserId(user.id);

      return NextResponse.json(
        { user },
        {
          status: 201,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
            ...buildRateLimitHeaders(rl),
          },
        },
      );
    } catch (error) {
      if (error instanceof Error && error.message.includes("Indian mobile")) {
        return handleApiError(new BadRequestError(error.message), {
          requestId,
          context: "POST /api/auth/register",
        });
      }
      return handleApiError(error, { requestId, context: "POST /api/auth/register" });
    }
  });
}
