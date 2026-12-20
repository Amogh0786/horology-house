import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { getOrderForAdmin } from "@/services/admin.service";
import { uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(request, "GET /api/admin/orders/[id]", async ({ requestId, setUserId }) => {
    try {
      const admin = await requireAdmin();
      setUserId(admin.userId);
      const { id } = uuidParamSchema.parse(await context.params);
      const order = await getOrderForAdmin(id);

      return NextResponse.json(
        { order },
        { status: 200, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
      );
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/admin/orders/[id]" });
    }
  });
}
