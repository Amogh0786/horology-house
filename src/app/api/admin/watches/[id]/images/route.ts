import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { addWatchImageForAdmin } from "@/services/admin.service";
import { adminAddWatchImageSchema, uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withApiLogging(
    request,
    "POST /api/admin/watches/[id]/images",
    async ({ requestId, setUserId }) => {
      try {
        const admin = await requireAdmin();
        setUserId(admin.userId);
        const { id } = uuidParamSchema.parse(await context.params);
        const body: unknown = await request.json();
        const input = adminAddWatchImageSchema.parse(body);
        const image = await addWatchImageForAdmin(id, input);

        return NextResponse.json(
          { image },
          { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
        );
      } catch (error) {
        return handleApiError(error, {
          requestId,
          context: "POST /api/admin/watches/[id]/images",
        });
      }
    },
  );
}
