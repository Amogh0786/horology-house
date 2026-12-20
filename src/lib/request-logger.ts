import "server-only";
import { randomUUID } from "node:crypto";
import { logger } from "@/lib/logger";

const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

export const PUBLIC_CATALOG_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

export function resolveRequestId(headers: Headers): string {
  const inbound = headers.get("x-request-id")?.trim();
  if (inbound && VALID_REQUEST_ID.test(inbound)) {
    return inbound;
  }
  return randomUUID();
}

export interface ApiLogContext {
  requestId: string;
  setUserId: (userId: string | null | undefined) => void;
}

export function logApiAccess(params: {
  requestId: string;
  method: string;
  route: string;
  status: number;
  latencyMs: number;
  userId?: string | null;
}): void {
  const payload = {
    requestId: params.requestId,
    method: params.method,
    route: params.route,
    status: params.status,
    latencyMs: Number(params.latencyMs.toFixed(1)),
    userId: params.userId ?? null,
  };

  if (params.status >= 500) {
    logger.error(payload, "API request failed");
  } else if (params.status >= 400) {
    logger.warn(payload, "API request rejected");
  } else {
    logger.info(payload, "API request completed");
  }
}

export async function withApiLogging(
  request: Request,
  route: string,
  handler: (ctx: ApiLogContext) => Promise<Response>,
): Promise<Response> {
  const requestId = resolveRequestId(request.headers);
  const startedAt = performance.now();
  let userId: string | null = null;

  const ctx: ApiLogContext = {
    requestId,
    setUserId(value) {
      userId = value ?? null;
    },
  };

  const response = await handler(ctx);
  const latencyMs = performance.now() - startedAt;

  // Ensure correlation header is stamped even if an inner handler omitted it.
  if (!response.headers.get("x-request-id")) {
    response.headers.set("X-Request-Id", requestId);
  }

  logApiAccess({
    requestId,
    method: request.method,
    route,
    status: response.status,
    latencyMs,
    userId,
  });

  return response;
}
