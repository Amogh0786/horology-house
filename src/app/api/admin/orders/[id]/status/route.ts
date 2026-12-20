import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { updateOrderStatusForAdmin } from "@/services/admin.service";
import { adminUpdateOrderStatusSchema, uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(
    request,
    "PATCH /api/admin/orders/[id]/status",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id } = uuidParamSchema.parse(await context.params);
        const body: unknown = await request.json();
        const input = adminUpdateOrderStatusSchema.parse(body);

        const order = await updateOrderStatusForAdmin({
          orderId: id,
          adminUserId: admin.userId,
          input,
        });

        return NextResponse.json(
          { order },
          { status: 200, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
        );
      } catch (error) {
        return handleApiError(error, {
          requestId,
          context: "PATCH /api/admin/orders/[id]/status",
        });
      }
    },
  );
}
