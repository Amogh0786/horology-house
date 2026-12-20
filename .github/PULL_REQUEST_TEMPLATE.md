## Summary

<!-- Describe what changed and why. Link relevant issue/ticket numbers. -->

-

## Scope & Architecture

- [ ] Layering strictly respected (`src/app/` → `src/services/` → `src/repositories/`; zero direct Prisma / `@/lib/db` imports in `src/app/`).
- [ ] All API inputs and env variables validated with strict Zod schemas (`.strict()`).
- [ ] Schema changes use versioned Prisma migrations (expand-and-contract for zero downtime; no destructive drops in the same release).

## Security & Integrity Checklist

- [ ] **Server-side pricing:** No client-supplied prices, discounts, or totals are accepted; `OrderItem.unitPricePaise` snapshots DB price.
- [ ] **Atomic inventory:** Stock decrements happen conditionally inside `prisma.$transaction()` (`stockQty >= qty`).
- [ ] **Idempotency:** Checkout and webhook handlers enforce `Idempotency-Key` / provider event deduplication.
- [ ] **Auth & RBAC:** `/api/admin/*` routes enforce `ADMIN` + MFA server-side; customer order lookups enforce `order.userId === session.user.id`.
- [ ] **Rate limiting & headers:** New public/auth/checkout routes use `assertRateLimit()` and `withApiLogging()`.
- [ ] **Sanitization & secrets:** User-submitted text sanitized against XSS; no secrets prefixed with `NEXT_PUBLIC_`; no `.env` or PII committed.
- [ ] **Error handling:** All API errors route through `handleApiError()` (no leaked stack traces or SQL details).

## Horology UI & Accessibility Checklist

- [ ] Follows Ethos-inspired palette (`#F8F7F4`, `#FFFFFF`, `#111111`, `#5C5B57`, `#E6E3DC`, subtle `#A6894C` accents) and `Playfair Display` + `Inter`.
- [ ] All prices and stock counts use `tabular-nums`; product frames maintain `4:5` portrait aspect ratio.
- [ ] Zero banned visuals (no purple/blue gradients, neon glows, glassmorphism, heavy shadows, emojis in UI buttons/headings, or cliché slogans).
- [ ] WCAG 2.2 AA verified (keyboard nav, visible focus rings, 4.5:1 contrast, descriptive alt text) and mobile layout verified down to 360px.

## Verification Evidence

- [ ] `npm run format:check`
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm test`
- [ ] `npx playwright test`
- [ ] `npm run build`
