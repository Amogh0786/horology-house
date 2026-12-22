import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { createWatchForAdmin, listWatchesForAdmin } from "@/services/admin.service";
import { adminCreateWatchSchema, adminWatchListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/admin/watches", async ({ requestId, setUserId }) => {
    try {
      const admin = await requireAdmin();
      setUserId(admin.userId);
      const { searchParams } = new URL(request.url);
      const query = adminWatchListQuerySchema.parse({
        q: searchParams.get("q") || undefined,
        brand: searchParams.get("brand") || undefined,
        status: searchParams.get("status") || undefined,
        page: searchParams.get("page") || undefined,
        pageSize: searchParams.get("pageSize") || undefined,
      });

      const data = await listWatchesForAdmin(query);
      return NextResponse.json(data, {
        status: 200,
        headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/admin/watches" });
    }
  });
}

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/admin/watches", async ({ requestId, setUserId }) => {
    try {
      const admin = await requireAdmin();
      setUserId(admin.userId);
      const body: unknown = await request.json();
      const input = adminCreateWatchSchema.parse(body);
      const watch = await createWatchForAdmin(input, admin.userId);

      return NextResponse.json(
        { watch },
        {
          status: 201,
          headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
        },
      );
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/admin/watches" });
    }
  });
}
