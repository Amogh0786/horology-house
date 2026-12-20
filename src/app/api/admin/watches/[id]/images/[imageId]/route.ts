import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { deleteWatchImageForAdmin, updateWatchImageForAdmin } from "@/services/admin.service";
import { adminUpdateWatchImageSchema, watchImageParamsSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; imageId: string }> },
) {
  return withApiLogging(
    request,
    "PATCH /api/admin/watches/[id]/images/[imageId]",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id, imageId } = watchImageParamsSchema.parse(await context.params);
        const body: unknown = await request.json();
        const input = adminUpdateWatchImageSchema.parse(body);
        const image = await updateWatchImageForAdmin(id, imageId, input);

        return NextResponse.json(
          { image },
          { status: 200, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
        );
      } catch (error) {
        return handleApiError(error, {
          requestId,
          context: "PATCH /api/admin/watches/[id]/images/[imageId]",
        });
      }
    },
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; imageId: string }> },
) {
  return withApiLogging(
    request,
    "DELETE /api/admin/watches/[id]/images/[imageId]",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id, imageId } = watchImageParamsSchema.parse(await context.params);
        await deleteWatchImageForAdmin(id, imageId);

        return NextResponse.json(
          { deleted: true },
          { status: 200, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
        );
      } catch (error) {
        return handleApiError(error, {
          requestId,
          context: "DELETE /api/admin/watches/[id]/images/[imageId]",
        });
      }
    },
  );
}
