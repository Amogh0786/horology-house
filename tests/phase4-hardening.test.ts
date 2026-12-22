import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/services/auth.service", () => ({
  logoutCurrentSession: vi.fn().mockResolvedValue(undefined),
}));

beforeAll(() => {
  process.env.DATABASE_URL ??=
    "postgresql://horology:horology_local_dev@localhost:5432/horology?schema=public";
  process.env.AUTH_SECRET ??= "test_auth_secret_0123456789abcdef0123456789abcdef";
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

describe("Phase 4 Production Hardening", () => {
  it("enforces all rate-limit tiers and returns 429 with Retry-After via route handlers", async () => {
    const { resetMemoryRateLimitsForTest, assertRateLimit } = await import("@/lib/rate-limit");
    const { RateLimitError } = await import("@/lib/errors");
    const { GET: searchWatches } = await import("@/app/api/watches/search/route");
    const { POST: logoutRoute } = await import("@/app/api/auth/logout/route");

    resetMemoryRateLimitsForTest();

    // 1. /api/checkout/cod/send-otp bucket: 5 req/min per IP
    for (let i = 0; i < 5; i += 1) {
      await assertRateLimit("cod_send_otp", "ip:203.0.113.10");
    }
    await expect(assertRateLimit("cod_send_otp", "ip:203.0.113.10")).rejects.toBeInstanceOf(
      RateLimitError,
    );

    // 2. /api/checkout/* & /api/payments/* bucket: 10 req/min per IP + user
    for (let i = 0; i < 10; i += 1) {
      await assertRateLimit("checkout_payment", "ip:203.0.113.11:user:u1");
    }
    await expect(
      assertRateLimit("checkout_payment", "ip:203.0.113.11:user:u1"),
    ).rejects.toBeInstanceOf(RateLimitError);

    // 3. Real route test: /api/auth/logout (5 req/min per IP) -> 6th returns HTTP 429 + Retry-After
    for (let i = 0; i < 5; i += 1) {
      const req = new NextRequest("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.7" },
      });
      const res = await logoutRoute(req);
      expect(res.status).not.toBe(429);
    }
    const authBlocked = await logoutRoute(
      new NextRequest("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.7" },
      }),
    );
    expect(authBlocked.status).toBe(429);
    expect(Number(authBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(authBlocked.headers.get("cache-control")).toBe("no-store");
    expect(authBlocked.headers.get("x-request-id")).toBeTruthy();

    // 4. Real route test: /api/watches/search (60 req/min per IP) -> 61st returns 429, while 200 is edge-cached
    let firstRes: Response | undefined;
    for (let i = 0; i < 60; i += 1) {
      const req = new NextRequest("http://localhost:3000/api/watches/search?q=", {
        headers: { "x-forwarded-for": "198.51.100.88" },
      });
      const res = await searchWatches(req);
      expect(res.status).toBe(200);
      if (i === 0) {
        firstRes = res;
      }
    }
    expect(firstRes?.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(firstRes?.headers.get("x-ratelimit-limit")).toBe("60");

    const searchBlocked = await searchWatches(
      new NextRequest("http://localhost:3000/api/watches/search?q=", {
        headers: { "x-forwarded-for": "198.51.100.88" },
      }),
    );
    expect(searchBlocked.status).toBe(429);
    expect(Number(searchBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(searchBlocked.headers.get("cache-control")).toBe("no-store");
    expect(searchBlocked.headers.get("x-ratelimit-remaining")).toBe("0");
  });

  it("builds strict security headers, production CSP without unsafe-eval, and CORS allowlist", async () => {
    const {
      buildContentSecurityPolicy,
      buildSecurityHeaders,
      getAllowedCorsOrigins,
      isOriginAllowed,
    } = await import("@/lib/security-headers");

    const prodCsp = buildContentSecurityPolicy({ isDev: false, isHttpsOnly: true });
    expect(prodCsp).toContain("script-src 'self' 'unsafe-inline' https://checkout.razorpay.com");
    expect(prodCsp).not.toContain("'unsafe-eval'");
    expect(prodCsp).toContain("https://res.cloudinary.com");
    expect(prodCsp).toContain("https://utfs.io");
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("upgrade-insecure-requests");

    const headers = buildSecurityHeaders({ isDev: false, isHttpsOnly: true });
    const headerMap = new Map(headers.map((h) => [h.key, h.value]));
    expect(headerMap.get("Strict-Transport-Security")).toContain("max-age=63072000");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headerMap.get("Permissions-Policy")).toContain("camera=()");

    const allowed = getAllowedCorsOrigins({
      NEXT_PUBLIC_APP_URL: "https://horologyhouse.in",
      CORS_ALLOWED_ORIGINS: "https://admin.horologyhouse.in",
      NODE_ENV: "production",
    });
    expect(isOriginAllowed("https://horologyhouse.in", allowed)).toBe(true);
    expect(isOriginAllowed("https://admin.horologyhouse.in", allowed)).toBe(true);
    expect(isOriginAllowed("https://evil.example", allowed)).toBe(false);
  });

  it("sanitizes XSS payloads in plain-text and multiline user inputs via Zod validators", async () => {
    const { sanitizeMultilineText, sanitizePlainText } = await import("@/lib/sanitize");
    const { addressInputSchema } = await import("@/validators/address.validator");
    const { registerSchema } = await import("@/validators/auth.validator");

    expect(sanitizePlainText("<script>alert(1)</script>Aarav Mehta")).toBe("Aarav Mehta");
    expect(sanitizePlainText("<img src=x onerror=alert(1)>MG Road")).toBe("MG Road");
    expect(sanitizePlainText("javascript:alert(1) Baume & Mercier")).toBe(
      "alert(1) Baume & Mercier",
    );
    expect(sanitizeMultilineText("Line 1\n<svg onload=alert(1)>x</svg>\nLine 2")).toBe(
      "Line 1\n\nLine 2",
    );
    expect(sanitizePlainText("<scr<script>ipt>alert(1)</script>Omega")).not.toMatch(/<|script/i);
    expect(sanitizePlainText("<!--<!--nested-->-->Seamaster")).not.toContain("<!--");
    expect(sanitizePlainText("Safe prefix <script>alert(1)")).toBe("Safe prefix");
    expect(sanitizeMultilineText("java<script></script>script:alert(1) Tudor")).toBe(
      "alert(1) Tudor",
    );

    const parsedAddr = addressInputSchema.parse({
      fullName: "<script>evil()</script>Priya Nair",
      phone: "9876543210",
      line1: "14<b> Indiranagar</b> 100 Feet Rd",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560038",
    });
    expect(parsedAddr.fullName).toBe("Priya Nair");
    expect(parsedAddr.line1).toBe("14 Indiranagar 100 Feet Rd");

    const scriptOnlyName = registerSchema.safeParse({
      name: "<script>alert(1)</script>",
      email: "test@example.com",
      password: "StrongPassword123!",
    });
    expect(scriptOnlyName.success).toBe(false);
  });

  it("scrubs PII and secrets from Sentry error events", async () => {
    const { scrubSentryEvent } = await import("@/lib/sentry-scrub");

    const cleaned = scrubSentryEvent({
      type: undefined,
      event_id: "evt_1",
      user: { id: "user-123", email: "vip@example.com", username: "vip" },
      request: {
        headers: {
          authorization: "Bearer secret",
          cookie: "authjs.session-token=xyz",
          "x-razorpay-signature": "sig_123",
          "user-agent": "Mozilla/5.0",
        },
        data: {
          password: "pw",
          phone: "+919876543210",
          orderNumber: "HH-2026-1001",
        },
      },
      extra: {
        otpHash: "hash",
        safeCount: 2,
      },
    });

    expect(cleaned.user).toEqual({ id: "user-123" });
    expect(cleaned.request?.headers?.authorization).toBe("[REDACTED]");
    expect(cleaned.request?.headers?.cookie).toBe("[REDACTED]");
    expect(cleaned.request?.headers?.["x-razorpay-signature"]).toBe("[REDACTED]");
    expect(cleaned.request?.headers?.["user-agent"]).toBe("Mozilla/5.0");
    expect((cleaned.request?.data as Record<string, unknown>).password).toBe("[REDACTED]");
    expect((cleaned.request?.data as Record<string, unknown>).phone).toBe("[REDACTED]");
    expect((cleaned.request?.data as Record<string, unknown>).orderNumber).toBe("HH-2026-1001");
    expect(cleaned.extra?.otpHash).toBe("[REDACTED]");
    expect(cleaned.extra?.safeCount).toBe(2);
  });

  it("validates kill switches ENABLE_CHECKOUT and ENABLE_COD in env schema", async () => {
    const { parseEnv } = await import("@/lib/env");

    const paused = parseEnv({
      DATABASE_URL: "postgresql://horology:horology_local_dev@localhost:5432/horology",
      ENABLE_CHECKOUT: "false",
      ENABLE_COD: "false",
    });
    expect(paused.ENABLE_CHECKOUT).toBe(false);
    expect(paused.ENABLE_COD).toBe(false);

    const enabled = parseEnv({
      DATABASE_URL: "postgresql://horology:horology_local_dev@localhost:5432/horology",
    });
    expect(enabled.ENABLE_CHECKOUT).toBe(true);
    expect(enabled.ENABLE_COD).toBe(true);
  });
});
