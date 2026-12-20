import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { checkSystemHealth } from "@/services/health.service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  return withApiLogging(request, "GET /api/health", async ({ requestId }) => {
    try {
      const health = await checkSystemHealth(requestId);
      return NextResponse.json(health, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/health" });
    }
  });
}
