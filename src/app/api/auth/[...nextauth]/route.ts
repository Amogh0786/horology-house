import type { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { withApiLogging } from "@/lib/request-logger";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/auth/[...nextauth]", async () => {
    return handlers.GET(request);
  });
}

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/auth/[...nextauth]", async ({ requestId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("auth_api", `ip:${ip}`);
      const response = await handlers.POST(request);
      for (const [key, value] of Object.entries(buildRateLimitHeaders(rl))) {
        response.headers.set(key, value);
      }
      return response;
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/auth/[...nextauth]" });
    }
  });
}
