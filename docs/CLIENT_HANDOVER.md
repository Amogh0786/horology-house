# Client Handover Guide — Horology House

Operational guide for taking **Horology House** from live staging/demo into real-money production.

## 1. Live URLs & Portals

- **Storefront:** `https://horology-house.vercel.app` (replace with custom domain once connected)
- **Catalog:** `/watches`
- **Customer Orders & Tax Invoices:** `/account/orders`
- **Admin Operations Portal:** `/admin` (requires `ADMIN` role + mandatory TOTP MFA)
  - `/admin` — Revenue, pending confirmations, unpaid COD count, recent orders, low-stock alerts
  - `/admin/catalog` — Add/edit/archive watches, dynamic MRP & selling price updates, stock counts, image uploads
  - `/admin/orders` — Filter by `ONLINE`/`COD`, fulfillment status, and payment status; add courier tracking; mark COD orders `PAID` after delivery; issue Razorpay refunds; review `PaymentEvent` audit trails
  - `/admin/customers` — Complete account directory (including users with `0` orders), search & filter, saved delivery addresses, order history, and lifetime paid spend (password hashes and MFA secrets are never exposed)
- **Health Check:** `/api/health` (returns HTTP `200` with `database: "up"`)

## 2. First-Time Admin Setup

1. Sign in at `/account/sign-in` using the seeded admin email (`admin@horology.local`) or a newly created client admin account.
2. On first entry to `/admin`, you are automatically redirected to `/admin/mfa`.
3. Click **Generate Authenticator QR Code**, scan it with Google Authenticator, 1Password, or Authy, and confirm the 6-digit code.
4. **Before live launch:** Remove or rotate the seeded demo accounts (`admin@horology.local`, `customer@horology.local`), clear sample orders (`HH-2026-1001`, `HH-2026-1002`), and replace placeholder watch inventory/photography with the client's real stock and high-resolution imagery.

## 3. Environment Variables Required Before Accepting Real Orders

Set these in **Vercel → Project Settings → Environment Variables** (`Production` & `Preview`). Never prefix secret keys with `NEXT_PUBLIC_`, and trigger a redeploy after changing variables.

### Already Configured on Vercel

- `DATABASE_URL` & `DATABASE_URL_POOLED` (Prisma Postgres `horology-house-db`, `sin1`)
- `AUTH_SECRET` (Secret)
- `MFA_ENCRYPTION_KEY` (Secret, 64-char hex)
- `ADMIN_REQUIRE_MFA=true`
- `ENABLE_CHECKOUT=true`, `ENABLE_COD=true`, `COD_MAX_PAISE=2500000` (₹25,000)
- `ALLOW_LOCAL_UPLOADS_IN_PROD=false`
- `LOG_LEVEL=info`
- `NEXT_PUBLIC_APP_URL`

### Client Must Supply for Live Production

| Feature                                      | Variables                                                                                                                                                | Notes                                                                                                                                                                                                            |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Store Legal Identity (Invoices & Footer)** | `NEXT_PUBLIC_STORE_NAME`, `NEXT_PUBLIC_STORE_ADDRESS`, `NEXT_PUBLIC_STORE_SHORT_ADDRESS`, `NEXT_PUBLIC_STORE_GSTIN`, `NEXT_PUBLIC_STORE_CONCIERGE_EMAIL` | No code changes required; tax invoices omit GSTIN until set                                                                                                                                                      |
| **Razorpay Online Payments**                 | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`                                                                                      | Free Test Mode (`rzp_test_...`) first; switch to Live (`rzp_live_...`) after Razorpay KYC. Add webhook URL `https://<domain>/api/webhooks/razorpay` for `payment.captured`, `payment.failed`, `refund.processed` |
| **COD Phone OTP (SMS)**                      | `SMS_PROVIDER` (`msg91` or `twilio`) + provider credentials                                                                                              | `console_dev` intentionally returns `503` in production                                                                                                                                                          |
| **Admin Product Image Uploads**              | `IMAGE_STORAGE_PROVIDER` (`cloudinary` or `uploadthing`) + credentials                                                                                   | Serverless storage; local disk uploads are disabled in production                                                                                                                                                |
| **Shared Rate Limiting**                     | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                                     | Required before multi-instance production traffic                                                                                                                                                                |
| **Error Tracking & Source Maps**             | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`                                                              | Automatically scrubs PII before send                                                                                                                                                                             |
| **Custom Domain & CORS**                     | Update `NEXT_PUBLIC_APP_URL` and optional `CORS_ALLOWED_ORIGINS`                                                                                         | Point DNS A/CNAME records in Vercel → Domains                                                                                                                                                                    |

## 4. Pre-Launch Acceptance Checklist

- [ ] Custom domain connected with HTTPS verified and `NEXT_PUBLIC_APP_URL` updated.
- [ ] Real client legal address, GSTIN, and concierge email set in `NEXT_PUBLIC_STORE_*`.
- [ ] Real Razorpay test-mode payment, failure, webhook capture, and refund tested end-to-end.
- [ ] Real DLT-approved SMS OTP delivered via `msg91` or `twilio` for a COD test order.
- [ ] Admin image upload tested via `cloudinary` or `uploadthing`.
- [ ] Upstash Redis + Sentry configured and verified.
- [ ] Seeded demo accounts/orders removed and real catalog imported with verified pricing & stock.
- [ ] `k6` load test (`tests/load/checkout-load.k6.js`) and Lighthouse CI (`.lighthouserc.json`) run against staging.
- [ ] GitHub Environments (`staging`, `production-approval`, `production`) and deploy secrets configured if using CI-triggered deploys.

## 5. Emergency Controls & Operations

- **Pause all checkouts immediately:** Set `ENABLE_CHECKOUT=false` in Vercel and redeploy.
- **Disable Cash on Delivery only:** Set `ENABLE_COD=false` in Vercel and redeploy.
- **Backups, migrations, and sub-60s rollback:** See [OPERATIONS.md](OPERATIONS.md).
- **WAF, DDoS, and CDN rules:** See [TRAFFIC_AND_CDN.md](TRAFFIC_AND_CDN.md).
