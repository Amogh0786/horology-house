import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { getInventoryTrackerForAdmin } from "@/services/admin-inventory.service";
import { adminInventoryListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/admin/inventory", async ({ requestId, setUserId }) => {
    try {
      const admin = await requireAdmin();
      setUserId(admin.userId);
      const { searchParams } = new URL(request.url);
      const query = adminInventoryListQuerySchema.parse({
        q: searchParams.get("q") || undefined,
        brand: searchParams.get("brand") || undefined,
        stockStatus: searchParams.get("stockStatus") || undefined,
        status: searchParams.get("status") || undefined,
        page: searchParams.get("page") || undefined,
        pageSize: searchParams.get("pageSize") || undefined,
      });

      const data = await getInventoryTrackerForAdmin(query);
      return NextResponse.json(data, {
        status: 200,
        headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/admin/inventory" });
    }
  });
}
