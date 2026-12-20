import { NextResponse, type NextRequest } from "next/server";
import {
  buildCorsHeaders,
  buildSecurityHeaders,
  getAllowedCorsOrigins,
  isOriginAllowed,
} from "@/lib/security-headers";

const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

// Mutating / private API prefixes that must reject disallowed cross-origin browser requests.
const STRICT_ORIGIN_API_PREFIXES = [
  "/api/auth/",
  "/api/cart",
  "/api/checkout/",
  "/api/payments/",
  "/api/addresses",
  "/api/orders",
  "/api/admin/",
];

function resolveRequestId(request: NextRequest): string {
  const inbound = request.headers.get("x-request-id")?.trim();
  if (inbound && VALID_REQUEST_ID.test(inbound)) {
    return inbound;
  }
  return crypto.randomUUID();
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  const headers = buildSecurityHeaders({
    isDev: process.env.NODE_ENV === "development",
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN ?? process.env.SENTRY_DSN,
    isHttpsOnly: process.env.NODE_ENV === "production",
  });
  for (const { key, value } of headers) {
    response.headers.set(key, value);
  }
  return response;
}

export function proxy(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const origin = request.headers.get("origin");

  // Enforce explicit CORS allowlist on /api/* (webhooks are server-to-server with HMAC signatures).
  if (isApi && !pathname.startsWith("/api/webhooks/")) {
    const allowedOrigins = getAllowedCorsOrigins({
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      CORS_ALLOWED_ORIGINS: process.env.CORS_ALLOWED_ORIGINS,
      NODE_ENV: process.env.NODE_ENV,
    });

    if (request.method === "OPTIONS") {
      if (!origin || !isOriginAllowed(origin, allowedOrigins)) {
        const denied = NextResponse.json(
          {
            error: {
              code: "CORS_ORIGIN_DENIED",
              message: "Origin not permitted.",
              requestId,
            },
          },
          { status: 403, headers: { "X-Request-Id": requestId, "Cache-Control": "no-store" } },
        );
        return applySecurityHeaders(denied);
      }

      const preflight = new NextResponse(null, {
        status: 204,
        headers: {
          ...buildCorsHeaders(origin),
          "X-Request-Id": requestId,
        },
      });
      return applySecurityHeaders(preflight);
    }

    if (origin) {
      const sameOrigin = origin === request.nextUrl.origin;
      const allowed = sameOrigin || isOriginAllowed(origin, allowedOrigins);
      const isStrictRoute = STRICT_ORIGIN_API_PREFIXES.some((prefix) =>
        pathname.startsWith(prefix),
      );
      const isMutating = request.method !== "GET" && request.method !== "HEAD";

      if (!allowed && (isStrictRoute || isMutating)) {
        const denied = NextResponse.json(
          {
            error: {
              code: "CORS_ORIGIN_DENIED",
              message: "Cross-origin request rejected.",
              requestId,
            },
          },
          { status: 403, headers: { "X-Request-Id": requestId, "Cache-Control": "no-store" } },
        );
        return applySecurityHeaders(denied);
      }

      const requestHeaders = new Headers(request.headers);
      requestHeaders.set("x-request-id", requestId);
      const response = NextResponse.next({ request: { headers: requestHeaders } });
      response.headers.set("x-request-id", requestId);

      if (allowed) {
        for (const [k, v] of Object.entries(buildCorsHeaders(origin))) {
          response.headers.set(k, v);
        }
      }
      return applySecurityHeaders(response);
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("x-request-id", requestId);

  return applySecurityHeaders(response);
}

export const config = {
  matcher: [
    // Run on all pages and API routes; skip static build artifacts and optimized images.
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|images/|uploads/).*)",
  ],
};
