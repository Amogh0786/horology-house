import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { processRazorpayWebhook } from "@/services/checkout.service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/webhooks/razorpay", async ({ requestId }) => {
    try {
      // Read raw body BEFORE parsing JSON so HMAC-SHA256 matches Razorpay's exact signed payload.
      const rawBody = await request.text();
      const signatureHeader = request.headers.get("x-razorpay-signature");
      const eventIdHeader = request.headers.get("x-razorpay-event-id");

      const result = await processRazorpayWebhook({
        rawBody,
        signatureHeader,
        eventIdHeader,
      });

      return NextResponse.json(result, {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      });
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/webhooks/razorpay" });
    }
  });
}
