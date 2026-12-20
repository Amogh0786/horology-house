import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guards";
import { handleApiError } from "@/lib/errors";
import { withApiLogging } from "@/lib/request-logger";
import { getAddressesForUser, saveAddressForUser } from "@/services/address.service";
import { addressInputSchema } from "@/validators/address.validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return withApiLogging(request, "GET /api/addresses", async ({ requestId, setUserId }) => {
    try {
      const user = await requireAuth();
      setUserId(user.userId);
      const addresses = await getAddressesForUser(user.userId);
      return NextResponse.json(
        { addresses },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
          },
        },
      );
    } catch (error) {
      return handleApiError(error, { requestId, context: "GET /api/addresses" });
    }
  });
}

export async function POST(request: NextRequest) {
  return withApiLogging(request, "POST /api/addresses", async ({ requestId, setUserId }) => {
    try {
      const user = await requireAuth();
      setUserId(user.userId);
      const body: unknown = await request.json();
      const input = addressInputSchema.parse(body);
      const address = await saveAddressForUser(user.userId, input);

      return NextResponse.json(
        { address },
        {
          status: 201,
          headers: {
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
          },
        },
      );
    } catch (error) {
      return handleApiError(error, { requestId, context: "POST /api/addresses" });
    }
  });
}
