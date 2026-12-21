# Horology House

Production-grade luxury watch e-commerce storefront, transactional checkout engine, and administrator operations portal inspired by Ethos Watches. Built with strict clean-architecture layering, server-side pricing integrity, atomic inventory locking, mandatory admin MFA, and automated quality gates.

## Key Capabilities

- **Editorial Storefront (`/` & `/watches`):** Multi-axis horology filtering (Brand, Movement, Case Diameter, Strap Material, Water Resistance, Gender, Price Range) synced with shareable URL query parameters, debounced live search popover, slide-over server-verified cart drawer, Product Detail Pages with dial zoom and delivery pincode estimator, watch guide, brand directory, and order tracking.
- **Customer Account (`/account/orders`):** Order history, fulfillment/payment timeline, and printable GST-inclusive HTML tax invoice view.
- **Transactional Checkout (`/checkout`):**
  - **Online Payment (UPI, Card, Netbanking via Razorpay):** Server-created orders, HMAC-SHA256 payment verification (`POST /api/payments/razorpay/verify`), and raw-body HMAC webhook reconciliation (`POST /api/webhooks/razorpay`).
  - **Cash on Delivery (COD):** Configurable value cap (`COD_MAX_PAISE`, default `₹25,000`), 6-digit hashed phone OTP (5-minute TTL, max 3 attempts, single-use binding).
  - **Integrity Controls:** Authoritative PostgreSQL pricing with `OrderItem.unitPricePaise` snapshotting, conditional atomic stock decrements inside `prisma.$transaction()`, `Idempotency-Key` deduplication (sequential and concurrent), and separate `orderStatus` / `paymentStatus` state machines.
- **Admin Operations Portal (`/admin`):** Mandatory TOTP MFA (AES-256-GCM encrypted secrets, server-side JWT refresh), dynamic catalog/MRP/selling-price/stock management, MIME magic-byte validated image uploads, order stage transitions with courier tracking, COD payment marking, Razorpay refunds, and `PaymentEvent` audit trails.
- **Hardening & Observability:** Upstash Redis sliding-window rate limiting (with dev/CI in-memory fallback), strict CSP/HSTS/CORS security headers via `src/proxy.ts`, XSS input sanitization, Pino redacted JSON logs with `x-request-id` correlation IDs, Sentry client/server/edge instrumentation, operational kill switches (`ENABLE_CHECKOUT`, `ENABLE_COD`), and `.gitleaks.toml` secret-scanning rules.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`)
- **UI & Styling:** Tailwind CSS v4, shadcn/ui (`Playfair Display` + `Inter`, `tabular-nums`, `4:5` portrait frames, WCAG 2.2 AA)
- **Database & ORM:** PostgreSQL 17 + Prisma 7 (versioned migrations)
- **Validation & Auth:** Zod `.strict()` schemas, Auth.js v5 (`HttpOnly`, `SameSite=Lax`, `Secure` in prod) + RFC 6238 TOTP MFA
- **Payments & Infrastructure:** Razorpay SDK, Upstash Redis, Pino, Sentry
- **Testing & CI/CD:** Vitest, Playwright, `@axe-core/playwright`, k6, Lighthouse CI, GitHub Actions, Dependabot

## Architecture

Strict layering is enforced under `src/` (including ESLint import boundaries blocking direct database imports in `src/app/`):

```text
src/
├── app/          # Thin UI routes & HTTP route handlers (zero business logic or Prisma queries)
├── components/   # Storefront, checkout, admin, and UI components
├── validators/   # Strict Zod schemas (.strict()) with XSS sanitization transforms
├── services/     # Pricing, tax, checkout, inventory, auth/MFA, admin, and shipping logic
├── repositories/ # Prisma database queries and transactions only
└── lib/          # Env validation, logger, rate limiter, errors, security headers, Razorpay, TOTP
```

## Local Development

### 1. Prerequisites

- Node.js `>= 20.19.0`
- Docker Desktop (or a local PostgreSQL 17 instance)

### 2. Configure Environment & Start PostgreSQL

```bash
cp .env.example .env
# Set AUTH_SECRET (min 32 chars) and local SEED_* passwords in .env
docker compose up -d
```

### 3. Install, Migrate, Seed & Run

```bash
npm install
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

Visit `http://localhost:3000`. Health check endpoint: `GET /api/health` (executes `SELECT 1` against PostgreSQL).

> **Note:** External integrations fail closed when unconfigured in production. Set Razorpay, `SMS_PROVIDER` (`msg91` or `twilio`), `IMAGE_STORAGE_PROVIDER` (`cloudinary` or `uploadthing`), Upstash Redis, Sentry, and `MFA_ENCRYPTION_KEY` values in `.env` before production deployment.

## Verification & Quality Gates

```bash
npm run format:check   # Prettier formatting check
npm run typecheck      # next typegen && tsc --noEmit
npm run lint           # ESLint (including architecture boundary rules)
npm test               # Vitest unit & PostgreSQL integration suites
npx playwright test    # E2E buyer journeys + axe-core WCAG 2.2 AA audits
npm run build          # Production build verification
```

Performance and security artifacts:

- `tests/load/checkout-load.k6.js` — k6 load test (100 VUs browsing/searching + 20 concurrent checkouts)
- `.lighthouserc.json` — Core Web Vitals thresholds (Performance >= 90, Accessibility >= 95, Best Practices >= 95)
- `.github/workflows/ci-cd.yml` — Lint/typecheck, `npm audit`, Gitleaks, CodeQL, Semgrep, Vitest, Playwright, staging deploy, manual approval gate, and production deploy
- `scripts/verify-backup-restore.sh` — Staging backup and restore verification drill

## Documentation

- [docs/CLIENT_HANDOVER.md](docs/CLIENT_HANDOVER.md) — Live URLs, admin onboarding, production env checklist, and launch acceptance steps
- [docs/OPERATIONS.md](docs/OPERATIONS.md) — PITR backup schedule, expand-and-contract migrations, kill switches, and rollback runbook
- [docs/TRAFFIC_AND_CDN.md](docs/TRAFFIC_AND_CDN.md) — Cloudflare WAF/DDoS, edge rate limiting, and caching strategy
- [AGENTS.md](AGENTS.md) — Repository engineering and design invariants
