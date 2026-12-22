import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { adjustWatchStockForAdmin } from "@/services/admin-inventory.service";
import { adminAdjustStockSchema, uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(
    request,
    "POST /api/admin/inventory/[id]/adjust",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id } = uuidParamSchema.parse(await context.params);
        const body: unknown = await request.json();
        const input = adminAdjustStockSchema.parse(body);

        const result = await adjustWatchStockForAdmin({
          watchId: id,
          adminUserId: admin.userId,
          input,
        });

        return NextResponse.json(result, {
          status: 200,
          headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
        });
      } catch (error) {
        return handleApiError(error, {
          requestId,
          context: "POST /api/admin/inventory/[id]/adjust",
        });
      }
    },
  );
}
