import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { assertRateLimit, buildRateLimitHeaders, extractClientIp } from "@/lib/rate-limit";
import { PUBLIC_CATALOG_CACHE_CONTROL, withApiLogging } from "@/lib/request-logger";
import { liveSearchWatches } from "@/services/watch.service";
import { watchSearchQuerySchema } from "@/validators/watch.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/watches/search", async ({ requestId }) => {
    try {
      const ip = extractClientIp(request.headers);
      const rl = await assertRateLimit("watch_search", `ip:${ip}`);
      const rlHeaders = buildRateLimitHeaders(rl);

      const q = request.nextUrl.searchParams.get("q") ?? "";
      if (!q.trim()) {
        return NextResponse.json(
          { watches: [], brands: [] },
          {
            status: 200,
            headers: {
              "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL,
              "X-Request-Id": requestId,
              ...rlHeaders,
            },
          },
        );
      }

      const parsed = watchSearchQuerySchema.parse({ q });
      const data = await liveSearchWatches(parsed.q);

      return NextResponse.json(data, {
        status: 200,
        headers: {
          "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL,
          "X-Request-Id": requestId,
          ...rlHeaders,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/watches/search" });
    }
  });
}
