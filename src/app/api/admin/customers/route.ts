import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { listCustomersForAdmin } from "@/services/admin-customer.service";
import { adminCustomerListQuerySchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/admin/customers", async ({ requestId, setUserId }) => {
    try {
      const admin = await requireAdmin();
      setUserId(admin.userId);
      const { searchParams } = new URL(request.url);
      const query = adminCustomerListQuerySchema.parse({
        q: searchParams.get("q") || undefined,
        role: searchParams.get("role") || undefined,
        status: searchParams.get("status") || undefined,
        page: searchParams.get("page") || undefined,
        pageSize: searchParams.get("pageSize") || undefined,
      });

      const data = await listCustomersForAdmin(query);
      return NextResponse.json(data, {
        status: 200,
        headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/admin/customers" });
    }
  });
}
