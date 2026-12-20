// Shared security headers & CORS helpers (safe for next.config.ts, proxy.ts, and tests).

export interface SecurityHeaderEntry {
  key: string;
  value: string;
}

const IMAGE_CDN_ORIGINS = ["https://res.cloudinary.com", "https://utfs.io", "https://*.ufs.sh"];

const RAZORPAY_SCRIPT_ORIGINS = ["https://checkout.razorpay.com"];
const RAZORPAY_IMG_ORIGINS = ["https://cdn.razorpay.com", "https://checkout.razorpay.com"];
const RAZORPAY_CONNECT_ORIGINS = [
  "https://api.razorpay.com",
  "https://checkout.razorpay.com",
  "https://lumberjack.razorpay.com",
];
const RAZORPAY_FRAME_ORIGINS = ["https://api.razorpay.com", "https://checkout.razorpay.com"];

function extractOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getAllowedCorsOrigins(envSource: {
  NEXT_PUBLIC_APP_URL?: string;
  CORS_ALLOWED_ORIGINS?: string;
  NODE_ENV?: string;
}): string[] {
  const origins = new Set<string>();

  const primaryOrigin = extractOrigin(envSource.NEXT_PUBLIC_APP_URL);
  if (primaryOrigin) {
    origins.add(primaryOrigin);
  }

  if (envSource.CORS_ALLOWED_ORIGINS) {
    for (const part of envSource.CORS_ALLOWED_ORIGINS.split(",")) {
      const parsed = extractOrigin(part);
      if (parsed) {
        origins.add(parsed);
      }
    }
  }

  if (envSource.NODE_ENV !== "production" && origins.size === 0) {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }

  return [...origins];
}

export function isOriginAllowed(origin: string, allowedOrigins: readonly string[]): boolean {
  const normalized = extractOrigin(origin);
  if (!normalized) {
    return false;
  }
  return allowedOrigins.includes(normalized);
}

export function buildContentSecurityPolicy(options?: {
  isDev?: boolean;
  sentryDsn?: string;
  isHttpsOnly?: boolean;
}): string {
  const isDev = options?.isDev ?? process.env.NODE_ENV === "development";
  const isHttpsOnly = options?.isHttpsOnly ?? process.env.NODE_ENV === "production";
  const sentryOrigin = extractOrigin(options?.sentryDsn);

  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    ...RAZORPAY_SCRIPT_ORIGINS,
  ];
  const imgSrc = ["'self'", "data:", ...IMAGE_CDN_ORIGINS, ...RAZORPAY_IMG_ORIGINS];
  const connectSrc = [
    "'self'",
    ...RAZORPAY_CONNECT_ORIGINS,
    ...(sentryOrigin ? [sentryOrigin] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc.join(" ")}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(" ")}`,
    `frame-src ${RAZORPAY_FRAME_ORIGINS.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttpsOnly ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

export function buildSecurityHeaders(options?: {
  isDev?: boolean;
  sentryDsn?: string;
  isHttpsOnly?: boolean;
}): SecurityHeaderEntry[] {
  return [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    {
      key: "X-Content-Type-Options",
      value: "nosniff",
    },
    {
      key: "X-Frame-Options",
      value: "DENY",
    },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Permissions-Policy",
      value:
        'camera=(), microphone=(), geolocation=(), interest-cohort=(), browsing-topics=(), payment=(self "https://checkout.razorpay.com")',
    },
    {
      key: "Cross-Origin-Opener-Policy",
      value: "same-origin-allow-popups",
    },
    {
      key: "X-DNS-Prefetch-Control",
      value: "off",
    },
  ];
}

export function buildCorsHeaders(allowedOrigin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Idempotency-Key, X-Request-Id",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}
