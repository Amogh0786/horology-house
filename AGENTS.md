# AGENTS.md — Production Horology E-Commerce Rules

## 1. Mission & Business Context
Build a production-grade luxury watch e-commerce platform visually inspired by Ethos Watches (editorial restraint, multi-axis horology discovery, high buyer trust).
- Store owner controls all watch pricing, inventory, and order fulfillment via `/admin`.
- Customers browse, search, filter, add to cart, and checkout via **Online Payment (UPI, Netbanking, Credit/Debit Card via Razorpay)** OR **Cash on Delivery (COD)**.

## 2. Locked Tech Stack (Do Not Substitute)
- **Framework:** Next.js (App Router, TypeScript strict mode, `noUncheckedIndexedAccess: true`)
- **Styling & UI:** Tailwind CSS + shadcn/ui (sharp/minimal radii: `rounded-sm` / `2px-4px`)
- **Database & ORM:** PostgreSQL + Prisma ORM (versioned migrations only)
- **Validation:** Zod at every API route, Server Action, and env boundary
- **Auth:** Auth.js (or Clerk) with `HttpOnly`, `Secure`, `SameSite=Lax` cookies; mandatory MFA for `ADMIN`
- **Payments:** Razorpay SDK (UPI, Netbanking, Cards) + cryptographic HMAC webhook verification + COD OTP flow
- **Rate Limiting:** Upstash Redis sliding-window limiter
- **Logging & Monitoring:** Pino (structured JSON, PII redacted) + Sentry
- **Testing:** Vitest (unit + integration), Playwright (E2E), k6 (load test script), Lighthouse CI

## 3. Clean Architecture Boundaries (Strict Enforcement)
Follow strict layering under `src/`:
- `src/app/` — Thin UI pages & HTTP route handlers ONLY. Zero business logic or raw Prisma queries.
- `src/validators/` — Zod schemas (strict mode: `.strict()` to reject unknown fields).
- `src/services/` — Business logic (pricing, tax, shipping, inventory locking, payment state transitions).
- `src/repositories/` — Prisma database queries only.
- `src/lib/` — Shared utilities (logger, rate-limiter, error classes, env parser, security headers).

## 4. Non-Negotiable Security & Integrity Invariants
- **Server-Side Pricing:** NEVER accept item prices, discounts, or totals from the client. Always fetch authoritative prices from PostgreSQL and snapshot `unitPricePaise` into `OrderItem` at order creation.
- **Atomic Inventory:** Always decrement stock inside `prisma.$transaction()` using conditional atomic updates (`WHERE id = ? AND stock >= qty`) to prevent overselling.
- **Idempotency:** Require an `Idempotency-Key` header on checkout and webhook handlers so retries never double-charge or duplicate orders.
- **Separate Status Machines:** Keep `orderStatus` (`PENDING_CONFIRMATION`, `CONFIRMED`, `PACKED`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `RETURNED`) separate from `paymentStatus` (`UNPAID`, `PENDING`, `PAID`, `FAILED`, `REFUND_INITIATED`, `REFUNDED`).
- **Authorization:** Verify `session.user.role === "ADMIN"` server-side on every `/api/admin/*` route and verify `order.userId === session.user.id` on every customer order lookup.
- **Error Handling:** Route all API errors through a centralized `handleApiError()` wrapper. Never leak stack traces, SQL errors, or internal IDs to clients. Wrap major UI sections in React Error Boundaries.
- **Secrets:** Validate all env vars at boot with Zod (`src/lib/env.ts`). Never prefix secrets with `NEXT_PUBLIC_`. Never commit `.env`.

## 5. Anti-"Vibecoded" Ethos-Inspired Design System
- **Palette:** Warm Alabaster background (`#F8F7F4`), Pure White cards (`#FFFFFF`), Obsidian text (`#111111`), Muted Slate secondary text (`#5C5B57`), Hairline borders (`#E6E3DC`), Muted Brushed Gold accent (`#A6894C`) used ONLY for subtle accents/active indicators.
- **Typography:** `Playfair Display` (headings/editorial titles) + `Inter` (UI, specs, navigation). Use `tabular-nums` on every price and stock number.
- **BANNED Visual Patterns:** NO purple/blue gradients, NO neon glows, NO glassmorphism blur cards, NO emojis in UI buttons/headings, NO cheesy AI marketing slogans ("Elevate your wrist game", "Timeless elegance redefined"), NO heavy drop shadows.
- **Horology Craft:** Consistent `4:5` portrait product image frames, crisp `1px` borders, generous whitespace, authentic watch filters (Brand, Movement, Case Diameter mm, Strap Material, Water Resistance, Gender, Price Range), and factual product specs.
- **Accessibility & Mobile:** WCAG 2.2 Level AA compliance (semantic HTML, 4.5:1 contrast, full keyboard navigation for galleries/drawers/modals, visible focus rings). Mobile-first tested down to 360px with sticky "Add to Cart" bar on Product Detail Pages.

## 6. Verification Loop (Required Before Reporting Done)
Never claim a task is finished until you execute and pass:
1. `npm run typecheck`
2. `npm run lint`
3. Relevant `npm test` or `npx playwright test` suites
4. Fix all failures autonomously before reporting back.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
