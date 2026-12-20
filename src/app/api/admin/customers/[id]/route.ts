import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { getCustomerForAdmin } from "@/services/admin-customer.service";
import { uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(
    request,
    "GET /api/admin/customers/[id]",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id } = uuidParamSchema.parse(await context.params);
        const customer = await getCustomerForAdmin(id);

        return NextResponse.json(
          { customer },
          {
            status: 200,
            headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
          },
        );
      } catch (error) {
        return handleApiError(error, { requestId, context: "GET /api/admin/customers/[id]" });
      }
    },
  );
}
