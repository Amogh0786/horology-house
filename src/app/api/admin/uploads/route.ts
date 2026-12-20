import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { BadRequestError, handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { MAX_IMAGE_UPLOAD_BYTES, storeValidatedWatchImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/admin/uploads", async ({ requestId, setUserId }) => {
    try {
      const admin = await requireAdmin();
      setUserId(admin.userId);

      const contentType = request.headers.get("content-type") ?? "";
      if (!contentType.includes("multipart/form-data")) {
        throw new BadRequestError("Upload must use multipart/form-data.");
      }

      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        throw new BadRequestError("Missing image file under field name 'file'.");
      }

      if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
        throw new BadRequestError("Image size must not exceed 5 MB.");
      }

      const arrayBuffer = await file.arrayBuffer();
      const stored = await storeValidatedWatchImage({
        declaredMime: file.type,
        buffer: Buffer.from(arrayBuffer),
      });

      return NextResponse.json(stored, {
        status: 201,
        headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/admin/uploads" });
    }
  });
}
