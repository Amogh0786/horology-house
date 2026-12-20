import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { PUBLIC_CATALOG_CACHE_CONTROL, withApiLogging } from "@/lib/request-logger";
import { getWatchDetailBySlug } from "@/services/watch.service";
import { watchSlugParamSchema } from "@/validators/watch.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  return withApiLogging(request, "GET /api/watches/[slug]", async ({ requestId }) => {
    try {
      const params = await context.params;
      const { slug } = watchSlugParamSchema.parse(params);
      const data = await getWatchDetailBySlug(slug);

      return NextResponse.json(data, {
        status: 200,
        headers: {
          "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL,
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/watches/[slug]" });
    }
  });
}
