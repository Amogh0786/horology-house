import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { PUBLIC_CATALOG_CACHE_CONTROL, withApiLogging } from "@/lib/request-logger";
import { listWatches } from "@/services/watch.service";
import { watchListQuerySchema } from "@/validators/watch.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/watches", async ({ requestId }) => {
    try {
      const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
      const parsed = watchListQuerySchema.parse(rawParams);
      const data = await listWatches(parsed);

      return NextResponse.json(data, {
        status: 200,
        headers: {
          "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL,
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/watches" });
    }
  });
}
