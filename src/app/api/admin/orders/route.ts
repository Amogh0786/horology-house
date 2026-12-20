import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { listOrdersForAdmin } from "@/services/admin.service";
import { adminOrderListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/admin/orders", async ({ requestId, setUserId }) => {
    try {
      const admin = await requireAdmin();
      setUserId(admin.userId);
      const { searchParams } = new URL(request.url);
      const query = adminOrderListQuerySchema.parse({
        paymentMethod: searchParams.get("paymentMethod") || undefined,
        orderStatus: searchParams.get("orderStatus") || undefined,
        paymentStatus: searchParams.get("paymentStatus") || undefined,
        q: searchParams.get("q") || undefined,
        page: searchParams.get("page") || undefined,
        pageSize: searchParams.get("pageSize") || undefined,
      });

      const data = await listOrdersForAdmin(query);
      return NextResponse.json(data, {
        status: 200,
        headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/admin/orders" });
    }
  });
}
