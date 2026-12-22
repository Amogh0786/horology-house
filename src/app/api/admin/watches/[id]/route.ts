import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import {
  archiveWatchForAdmin,
  getWatchForAdmin,
  updateWatchForAdmin,
} from "@/services/admin.service";
import { adminUpdateWatchSchema, uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(
    request,
    "GET /api/admin/watches/[id]",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id } = uuidParamSchema.parse(await context.params);
        const watch = await getWatchForAdmin(id);

        return NextResponse.json(
          { watch },
          { status: 200, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
        );
      } catch (error) {
        return handleApiError(error, { requestId, context: "GET /api/admin/watches/[id]" });
      }
    },
  );
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(
    request,
    "PATCH /api/admin/watches/[id]",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id } = uuidParamSchema.parse(await context.params);
        const body: unknown = await request.json();
        const input = adminUpdateWatchSchema.parse(body);
        const watch = await updateWatchForAdmin(id, input, admin.userId);

        return NextResponse.json(
          { watch },
          { status: 200, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
        );
      } catch (error) {
        return handleApiError(error, { requestId, context: "PATCH /api/admin/watches/[id]" });
      }
    },
  );
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(
    request,
    "DELETE /api/admin/watches/[id]",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id } = uuidParamSchema.parse(await context.params);
        // Soft archive keeps historical OrderItem foreign keys intact.
        const watch = await archiveWatchForAdmin(id);

        return NextResponse.json(
          { watch },
          { status: 200, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
        );
      } catch (error) {
        return handleApiError(error, { requestId, context: "DELETE /api/admin/watches/[id]" });
      }
    },
  );
}
