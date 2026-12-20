# Traffic Management, Edge Caching & Cloudflare WAF Rules

This document specifies **Layer 1 (Cloudflare Edge)** controls that sit in front of **Layer 2 (Application / Upstash Redis)** rate limiting in [`src/lib/rate-limit.ts`](../src/lib/rate-limit.ts).

## 1. Two-Layer Defense Architecture

| Layer                | Enforcement Point                                      | Purpose                                                                                                                                | Failure Mode                                                                           |
| -------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Layer 1 (Edge)**   | Cloudflare DDoS, WAF & Rate Limiting Rules             | Absorbs volumetric L3/L4/L7 floods, scrapers, and credential-stuffing bursts before requests reach Node.js or PostgreSQL.              | Blocks with HTTP `429` or Managed Challenge at CDN PoP.                                |
| **Layer 2 (Origin)** | Upstash Redis sliding-window (`src/lib/rate-limit.ts`) | Per-IP, per-user, and per-phone fine-grained protection across serverless/container instances. Dev/CI falls back to in-memory windows. | Returns HTTP `429` with `Retry-After`, `X-RateLimit-*`, and `Cache-Control: no-store`. |

## 2. Origin Lock-Down & Client IP Trust

`extractClientIp()` reads `CF-Connecting-IP` first, then the first hop of `X-Forwarded-For`, then `X-Real-IP`. To prevent clients from spoofing rate-limit keys:

1. Enable **Cloudflare Proxied DNS (Orange Cloud)** for all storefront and API hostnames.
2. Set **SSL/TLS Encryption Mode** to **Full (Strict)** with a Cloudflare Origin CA certificate.
3. Enable **Authenticated Origin Pulls (mTLS)** and restrict origin firewall ingress (`443/tcp`) strictly to [Cloudflare published IP ranges](https://www.cloudflare.com/ips/).
4. Configure a Cloudflare Transform Rule to strip untrusted inbound `X-Forwarded-For` overrides if an intermediate reverse proxy sits in front of Next.js.

## 3. Managed WAF & DDoS Protection

- **DDoS Protection:** Always-on HTTP DDoS Attack Protection set to default **Block** sensitivity on `/api/*` and **High** on `/api/auth/*`, `/api/checkout/*`, and `/api/watches/search`.
- **Managed Rulesets:** Enable **Cloudflare Managed Ruleset** and **Cloudflare OWASP Core Ruleset** (Paranoia Level 2, Score Threshold 40 for storefront, 25 for `/admin/*`).
- **Bot Management / Super Bot Fight Mode:**
  - Challenge automated traffic on `/api/auth/*` and `/api/checkout/*`.
  - Allow verified Razorpay webhook traffic (do **not** JS-challenge `POST /api/webhooks/razorpay`). Webhook authenticity is enforced via raw-body HMAC-SHA256 verification.

### Custom WAF Rules

| Priority | Rule Name                              | Expression                                                                                                                                                                                      | Action                                                                 |
| -------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1        | Bypass Challenge for Razorpay Webhooks | `(http.request.uri.path eq "/api/webhooks/razorpay" and http.request.method eq "POST")`                                                                                                         | Skip Bot Fight / Managed Challenge (origin still verifies HMAC-SHA256) |
| 2        | Block Script Uploads & Legacy Probes   | `(starts_with(http.request.uri.path, "/uploads/") and not (ends_with(http.request.uri.path, ".jpg") or ends_with(http.request.uri.path, ".png") or ends_with(http.request.uri.path, ".webp")))` | Block                                                                  |
| 3        | Block Common Scanner Paths             | `(http.request.uri.path contains "/.env" or http.request.uri.path contains "/wp-admin" or http.request.uri.path contains "/.git")`                                                              | Block                                                                  |
| 4        | Require Clean Method on Admin API      | `(starts_with(http.request.uri.path, "/api/admin/") and not (http.request.method in {"GET" "POST" "PATCH" "DELETE" "OPTIONS"}))`                                                                | Block                                                                  |

## 4. Rate Limiting Rules (Layer 1 vs Layer 2 Parity)

| Endpoint Pattern             | Method | Layer 1 (Cloudflare Edge)                       | Layer 2 (`src/lib/rate-limit.ts`)                                 | On Limit Action            |
| ---------------------------- | ------ | ----------------------------------------------- | ----------------------------------------------------------------- | -------------------------- |
| `/api/auth/*`                | `POST` | 5 req / 1 min per IP (Block 60s)                | `auth_api`: 5 req / 60s per IP + `auth_login`: 10 / 15m per email | HTTP `429` + `Retry-After` |
| `/api/checkout/cod/send-otp` | `POST` | 5 req / 1 min per IP (Block 60s)                | `cod_send_otp`: 5 req / 60s per IP & phone                        | HTTP `429` + `Retry-After` |
| `/api/checkout/*`            | `POST` | 10 req / 1 min per IP (Managed Challenge / 429) | `checkout_payment`: 10 req / 60s per IP + `userId`                | HTTP `429` + `Retry-After` |
| `/api/payments/*`            | `POST` | 10 req / 1 min per IP (Block 60s)               | `checkout_payment`: 10 req / 60s per IP + `userId`                | HTTP `429` + `Retry-After` |
| `/api/watches/search`        | `GET`  | 60 req / 1 min per IP (Block 60s)               | `watch_search`: 60 req / 60s per IP                               | HTTP `429` + `Retry-After` |
| `/api/orders/track`          | `POST` | 10 req / 1 min per IP                           | `order_track`: 10 req / 15m per IP                                | HTTP `429` + `Retry-After` |

> **Important:** Return status `429` responses always carry `Cache-Control: no-store` so Cloudflare never caches a throttled response for other users.

## 5. Edge Caching Rules

Public catalog read APIs emit `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` from the application:

- `GET /api/watches`
- `GET /api/watches/[slug]`
- `GET /api/watches/search`
- `GET /api/shipping/estimate`

Configure Cloudflare **Cache Rules** as follows:

| Rule Name                            | Expression                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Cache Eligibility  | Edge TTL                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------- |
| Cache Public Catalog APIs            | `(http.request.method eq "GET" and (http.request.uri.path eq "/api/watches" or starts_with(http.request.uri.path, "/api/watches/") or http.request.uri.path eq "/api/shipping/estimate"))`                                                                                                                                                                                                                                                                                                                                                                                                        | Eligible for cache | Respect Origin (`s-maxage=60, stale-while-revalidate=300`) |
| Cache Immutable Build Assets         | `(starts_with(http.request.uri.path, "/_next/static/"))`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Eligible for cache | 1 year (`immutable`)                                       |
| Cache Storefront Images              | `(starts_with(http.request.uri.path, "/images/") or starts_with(http.request.uri.path, "/uploads/"))`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Eligible for cache | 30 days                                                    |
| Bypass Private & Transactional Paths | `(starts_with(http.request.uri.path, "/api/auth") or starts_with(http.request.uri.path, "/api/cart") or starts_with(http.request.uri.path, "/api/checkout") or starts_with(http.request.uri.path, "/api/payments") or starts_with(http.request.uri.path, "/api/orders") or starts_with(http.request.uri.path, "/api/addresses") or starts_with(http.request.uri.path, "/api/admin") or starts_with(http.request.uri.path, "/api/webhooks") or starts_with(http.request.uri.path, "/account") or starts_with(http.request.uri.path, "/admin") or starts_with(http.request.uri.path, "/checkout"))` | Bypass cache       | N/A                                                        |

**Cache Key Hygiene:** Ensure Cloudflare includes the query string on `/api/watches` and `/api/watches/search` (standard cache level), and **never** caches responses carrying `Set-Cookie` or `Cache-Control: no-store`.

## 6. Cache Invalidation After Admin Catalog Edits

- Normal updates propagate within 60 seconds (`s-maxage=60`), or up to 360 seconds worst-case stale window during revalidation.
- For urgent price corrections or immediate stock-out removal, trigger a Cloudflare single-URL purge for `/api/watches`, `/api/watches/<slug>`, and `/api/watches/search`. Checkout **always** re-reads authoritative prices and stock straight from PostgreSQL inside `prisma.$transaction()`, so stale CDN cache can never cause an underpriced charge or oversell.
