import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate } from "k6/metrics";

/**
 * Horology House Load Test
 *
 * Scenarios:
 *   1. browse_and_search: ramps to 100 concurrent VUs browsing Home, Catalog, and Search API.
 *   2. concurrent_checkouts: 20 concurrent VUs hitting checkout initiation with unique Idempotency-Keys.
 *
 * Usage:
 *   k6 run -e BASE_URL=https://staging.example.com \
 *          -e CHECKOUT_AUTH_COOKIE="authjs.session-token=..." \
 *          -e CHECKOUT_ADDRESS_ID="<uuid>" \
 *          tests/load/checkout-load.k6.js
 */

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const CHECKOUT_AUTH_COOKIE = __ENV.CHECKOUT_AUTH_COOKIE || "";
const CHECKOUT_ADDRESS_ID = __ENV.CHECKOUT_ADDRESS_ID || "";

const rateLimitedHits = new Counter("rate_limited_429_total");
const unexpectedCheckoutErrors = new Rate("unexpected_checkout_errors");

export const options = {
  scenarios: {
    browse_and_search: {
      executor: "ramping-vus",
      exec: "browseAndSearch",
      startVUs: 10,
      stages: [
        { duration: "20s", target: 50 },
        { duration: "40s", target: 100 },
        { duration: "20s", target: 100 },
        { duration: "15s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
    concurrent_checkouts: {
      executor: "constant-vus",
      exec: "concurrentCheckout",
      vus: 20,
      duration: "60s",
      startTime: "15s",
    },
  },
  thresholds: {
    // Storefront browsing/search SLOs
    "http_req_duration{scenario:browse_and_search}": ["p(95)<500", "p(99)<1200"],
    "http_req_failed{scenario:browse_and_search}": ["rate<0.01"],
    // Checkout contention SLOs (expected 409 stock contention / 429 rate-limit are handled cleanly)
    "http_req_duration{scenario:concurrent_checkouts}": ["p(95)<1500", "p(99)<2500"],
    unexpected_checkout_errors: ["rate<0.05"],
  },
};

const SEARCH_TERMS = ["omega", "grand seiko", "tudor", "automatic", "chronograph", "dive"];

export function browseAndSearch() {
  const homeRes = http.get(`${BASE_URL}/`, { tags: { endpoint: "home" } });
  check(homeRes, {
    "home status 200": (r) => r.status === 200,
    "home has security header": (r) => Boolean(r.headers["X-Content-Type-Options"]),
  });

  const catalogRes = http.get(`${BASE_URL}/api/watches?sort=featured`, {
    tags: { endpoint: "catalog_api" },
  });
  if (catalogRes.status === 429) {
    rateLimitedHits.add(1);
  }
  check(catalogRes, {
    "catalog api 200 or 429": (r) => r.status === 200 || r.status === 429,
  });

  const q = SEARCH_TERMS[Math.floor(Math.random() * SEARCH_TERMS.length)];
  const searchRes = http.get(`${BASE_URL}/api/watches/search?q=${encodeURIComponent(q)}`, {
    tags: { endpoint: "search_api" },
  });
  if (searchRes.status === 429) {
    rateLimitedHits.add(1);
  }
  check(searchRes, {
    "search api 200 or 429": (r) => r.status === 200 || r.status === 429,
  });

  sleep(0.5 + Math.random());
}

export function concurrentCheckout() {
  const idempotencyKey = `k6_${__VU}_${__ITER}_${Date.now()}`;
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": idempotencyKey,
  };

  if (CHECKOUT_AUTH_COOKIE) {
    headers.Cookie = CHECKOUT_AUTH_COOKIE;
  }

  const payload = JSON.stringify({
    addressId: CHECKOUT_ADDRESS_ID || "11111111-1111-4111-8111-111111111111",
  });

  const res = http.post(`${BASE_URL}/api/checkout/razorpay/order`, payload, {
    headers,
    tags: { endpoint: "checkout_order" },
  });

  if (res.status === 429) {
    rateLimitedHits.add(1);
  }

  // Expected outcomes under load:
  //   - 200/201: Order created / idempotent replay
  //   - 400: Empty cart or invalid test address in smoke mode
  //   - 401: Unauthenticated dry-run when CHECKOUT_AUTH_COOKIE is omitted
  //   - 409: Clean out-of-stock rejection (overselling prevented)
  //   - 429: Sliding-window rate limit active
  //   - 503: Razorpay credentials not configured or kill-switch paused
  const expected = CHECKOUT_AUTH_COOKIE
    ? [200, 201, 400, 409, 429, 503].includes(res.status)
    : [401, 429].includes(res.status);

  unexpectedCheckoutErrors.add(!expected);
  check(res, {
    "checkout response is controlled": () => expected,
    "checkout never returns 500": (r) => r.status !== 500,
    "checkout returns correlation id": (r) => Boolean(r.headers["X-Request-Id"]),
  });

  sleep(0.5);
}
