# Bugs, Security Issues & Fix Plan — Horology House

Audit date: **2026-12-22**  
Status: **Open (Pending Fix)**

> Note: `node_modules` was not installed in the workspace during the static audit, so `npm run typecheck`, `npm run lint`, `npm run format:check`, and test suites still need to be executed after fixes are applied and dependencies are installed.

---

## Summary Table

| #   | Severity | Area                        | Issue                                                                                                                                          | Status    |
| --- | -------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 1   | High     | Security / Rate Limiting    | Spoofable `CF-Connecting-IP` header bypasses IP rate limits on non-Cloudflare hosts (e.g. Vercel)                                              | **Fixed** |
| 2   | High     | Stability / DoS             | Unbounded `memoryWindows` Map in fallback rate limiter leaks memory under unique IPs                                                           | **Fixed** |
| 3   | High     | Security / Admin MFA        | TOTP codes lack single-use replay protection within the 90s validity window                                                                    | Planned   |
| 4   | High     | Payments / Reliability      | Orphaned pending order & poisoned `Idempotency-Key` if `razorpayClient.orders.create()` fails                                                  | Planned   |
| 5   | High     | Payments / Schema           | Partial refunds unconditionally mark orders `REFUNDED`; single `@unique razorpayRefundId` collides on multiple partial refunds                 | Planned   |
| 6   | Medium   | Concurrency / Admin         | `adminMarkCodPaidTx()` lacks atomic `paymentStatus: "UNPAID"` guard (duplicate `PaymentEvent` race)                                            | Planned   |
| 7   | Medium   | Concurrency / Admin         | `adminUpdateOrderStatusTx()` lacks atomic `orderStatus` guard; cancelling a `PAID` order doesn't flag refund; `RETURNED` doesn't restore stock | Planned   |
| 8   | Medium   | Data Integrity              | `recordCapturedStockShortageTx()` overwrites customer delivery notes instead of appending                                                      | Planned   |
| 9   | Medium   | Reliability / External APIs | Missing `AbortSignal.timeout()` & `encodeURIComponent()` in Cloudinary, UploadThing, MSG91, and Twilio `fetch()` calls                         | Planned   |
| 10  | Medium   | DoS / Uploads               | `POST /api/admin/uploads` buffers entire `formData()` before checking `file.size`                                                              | Planned   |
| 11  | Medium   | Reliability / Auth          | `src/auth.ts` swallows all `assertRateLimit()` errors (including Redis outages) as invalid login                                               | Planned   |
| 12  | Low      | Security / Crypto           | `getMfaEncryptionKey()` falls back to deriving from `AUTH_SECRET` (rotating breaks MFA decryption)                                             | Planned   |
| 13  | Low      | Security / Admin MFA        | `initiateAdminMfaEnrollment()` allows unverified, already-enrolled admins to generate setup tokens                                             | Planned   |
| 14  | Low      | Code Hygiene                | Redundant `timingSafeEqual(Buffer.from("ok"), Buffer.from("ok"))` in `verifyCodVerificationOtp()`                                              | Planned   |
| 15  | Low      | Security / CSP              | Production CSP includes `script-src 'unsafe-inline'` instead of nonce-based CSP                                                                | Planned   |
| 16  | Low      | Input Sanitization          | `DANGEROUS_BLOCKS` regex only strips paired tags, leaving text inside unclosed `<script>` tags                                                 | Planned   |
| 17  | Low      | UX / Registration           | Duplicate phone during signup throws generic Prisma `P2002` error instead of explicit `ConflictError`                                          | Planned   |

---

## Detailed Findings & Planned Fixes

### High Severity

#### 1 & 2. IP Rate-Limit Spoofing & Unbounded Memory Leak — **Fixed**

- **Files changed:** `src/lib/env.ts`, `src/lib/rate-limit.ts`
- **Problem:**
  - `extractClientIp()` trusted `CF-Connecting-IP` unconditionally first, then the first hop of `X-Forwarded-For`. On deployments without Cloudflare origin lock-down (such as Vercel), attackers could spoof a random IP header on every request to bypass auth, OTP, checkout, and tracking limits.
  - `memoryWindows` never pruned expired keys for inactive IPs, leading to unbounded memory growth and OOM risk when Redis is unavailable.
- **What was fixed:**
  - Added `TRUST_CLOUDFLARE_HEADERS` (default `false`) in `src/lib/env.ts` so `CF-Connecting-IP` is only trusted when explicitly opted in.
  - Updated `extractClientIp()` to prefer `x-vercel-forwarded-for`, validate IP syntax (`^[0-9a-fA-F:.]{3,45}$`), and reject malformed header values before falling back to `x-forwarded-for`, `x-real-ip`, or `"local"`.
  - Replaced `memoryWindows` entries with `{ timestamps, expiresAt }`, added periodic expired-entry pruning (`60s`), and enforced a hard `MAX_MEMORY_KEYS = 10_000` cap with oldest-key eviction.

#### 3. TOTP Replay Window

- **File:** `src/lib/totp.ts`, `prisma/schema.prisma`, `src/services/auth.service.ts`
- **Problem:** `verifyTotpCode()` accepts time offsets `[-1, 0, 1]` (90 seconds) with no tracking of the last accepted time-step per user, allowing code replay within that window.
- **Planned Fix:** Track the last verified TOTP time-step (or hash) per admin user and atomically reject any code with `step <= lastUsedStep`.

#### 4. Orphaned Pending Order & Poisoned Idempotency Key on Razorpay Failure

- **File:** `src/services/checkout.service.ts`, `src/repositories/checkout.repository.ts`
- **Problem:** `initiateRazorpayOnlineOrder()` writes the `Order` row before calling `razorpayClient.orders.create()`. If Razorpay fails or times out, the order remains stuck with `razorpayOrderId = null` and the `Idempotency-Key` permanently fails with `409 Conflict`.
- **Planned Fix:** On Razorpay creation failure, clean up or mark the pending order attempt clearly and allow safe retry / recovery rather than poisoning the idempotency key.

#### 5. Partial Refund Handling & Single `razorpayRefundId` Constraint

- **File:** `src/repositories/checkout.repository.ts`, `src/repositories/admin-order.repository.ts`, `prisma/schema.prisma`
- **Problem:**
  - `recordRefundProcessedTx()` unconditionally sets `paymentStatus = "REFUNDED"` even when `refundedAmountPaise < order.totalPaise`.
  - `Order.razorpayRefundId` is `@unique` and single-valued, so multiple partial refunds cannot be stored cleanly on the order.
- **Planned Fix:** Accumulate `refundedAmountPaise` atomically, only transition to `REFUNDED` when cumulative refunds cover `totalPaise` (keep `PAID` or log partial refund event otherwise), and avoid colliding on `razorpayRefundId` when multiple refunds exist.

---

### Medium Severity

#### 6. TOCTOU Race in `adminMarkCodPaidTx()`

- **File:** `src/repositories/admin-order.repository.ts`
- **Problem:** Does not re-verify `paymentStatus: "UNPAID"` in an atomic `updateMany` inside the transaction. Concurrent requests can insert duplicate `cod.collected_on_delivery` `PaymentEvent` rows.
- **Planned Fix:** Use `tx.order.updateMany({ where: { id, paymentMethod: "COD", orderStatus: "DELIVERED", paymentStatus: "UNPAID" }, data: { paymentStatus: "PAID" } })` and throw `ConflictError` if `count !== 1`.

#### 7. TOCTOU Race & Missing Refund Flag in `adminUpdateOrderStatusTx()`

- **File:** `src/repositories/admin-order.repository.ts`, `src/services/admin.service.ts`
- **Problem:**
  - Does not assert `orderStatus: current.orderStatus` in the update `where` clause inside the transaction.
  - Cancelling a `PAID` online order restores stock without flagging that a refund is required.
  - Transitioning to `RETURNED` does not restore stock (clarify/handle intentionally if restocking is expected).
- **Planned Fix:** Use conditional `updateMany` checking the expected `orderStatus`, and append a clear audit event/note when cancelling a `PAID` online order so refund follow-up is never missed.

#### 8. Customer Delivery Notes Overwritten on Stock Shortage

- **File:** `src/repositories/checkout.repository.ts`
- **Problem:** `recordCapturedStockShortageTx()` replaces `order.notes` instead of preserving existing customer notes.
- **Planned Fix:** Append the shortage notice to existing `order.notes` (if any) rather than overwriting.

#### 9. Missing Timeouts & Unescaped URL Segments in External `fetch()` Calls

- **Files:** `src/lib/storage.ts`, `src/lib/sms.ts`
- **Problem:** Cloudinary, UploadThing, MSG91, and Twilio requests lack `AbortSignal.timeout()`, and `CLOUDINARY_CLOUD_NAME` / `TWILIO_ACCOUNT_SID` are interpolated without `encodeURIComponent()`.
- **Planned Fix:** Add `signal: AbortSignal.timeout(10_000)` to all external `fetch()` calls and wrap dynamic URL path segments in `encodeURIComponent()`.

#### 10. Multipart Upload Memory Buffering Before Size Check

- **File:** `src/app/api/admin/uploads/route.ts`
- **Problem:** `request.formData()` buffers the full request body before checking `file.size > MAX_IMAGE_UPLOAD_BYTES`.
- **Planned Fix:** Pre-check the `Content-Length` header and reject oversized requests with `413` / `400` before calling `request.formData()`.

#### 11. Rate-Limit / Redis Errors Swallowed in `authorize()`

- **File:** `src/auth.ts`
- **Problem:** `catch { return null; }` masks Redis/infrastructure failures as "Invalid email or password."
- **Planned Fix:** Only return `null` when the caught error is a `RateLimitError`; log and surface/propagate unexpected infrastructure errors.

---

### Low Severity

#### 12. `MFA_ENCRYPTION_KEY` Fallback Coupled to `AUTH_SECRET`

- **File:** `src/lib/totp.ts`
- **Problem:** Rotating `AUTH_SECRET` breaks decryption of all enrolled admin MFA secrets if `MFA_ENCRYPTION_KEY` is omitted.
- **Planned Fix:** Require dedicated `MFA_ENCRYPTION_KEY` in production (or log a loud startup warning in non-prod).

#### 13. Unverified Admin Can Hit MFA Setup Endpoint

- **File:** `src/services/auth.service.ts`
- **Problem:** `initiateAdminMfaEnrollment()` does not check whether `dbUser.mfaEnabled && !sessionUser.mfaVerified`.
- **Planned Fix:** Reject with `ForbiddenError(..., "MFA_REQUIRED")` before generating a QR code or setup token.

#### 14. Dead `timingSafeEqual` Call

- **File:** `src/services/checkout.service.ts`
- **Problem:** `verifyCodVerificationOtp()` has `!timingSafeEqual(Buffer.from("ok"), Buffer.from("ok"))`, which is redundant and always `true`.
- **Planned Fix:** Remove the redundant check (already handled inside `verifyPassword()`).

#### 15. Production CSP Uses `script-src 'unsafe-inline'`

- **File:** `src/lib/security-headers.ts`
- **Problem:** Reduces XSS defense-in-depth in production.
- **Planned Fix:** Evaluate nonce-based CSP in `src/proxy.ts` when compatible with Next.js App Router and Razorpay Checkout.

#### 16. Unclosed Dangerous Tag Body in Sanitizer

- **File:** `src/lib/sanitize.ts`
- **Problem:** `DANGEROUS_BLOCKS` only strips paired tags (`<script>...</script>`), leaving text after an unclosed `<script>`.
- **Planned Fix:** Strip unclosed dangerous block openings to end-of-string if needed, while preserving normal punctuation.

#### 17. Generic Error on Duplicate Phone at Registration

- **File:** `src/services/auth.service.ts`
- **Problem:** Duplicate `email` returns a friendly `ConflictError`, but duplicate `phone` falls through to Prisma `P2002` with a generic message.
- **Planned Fix:** Check for an existing phone number (or inspect `P2002` target fields) and return `"An account with this phone number already exists."`

---

## Checks That Passed Cleanly

- **Clean Architecture:** Zero Prisma/DB imports inside `src/app/`.
- **Admin RBAC:** Every route under `src/app/api/admin/` calls `requireAdmin()`.
- **XSS / Code Exec:** Zero uses of `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, `new Function`, or `console.log()` in `src/`.
- **Razorpay Webhooks:** Reads raw body prior to JSON parsing and validates HMAC-SHA256 with timing-safe comparison.

---

## Verification Loop After Fixes

1. `npm install`
2. `npm run typecheck`
3. `npm run lint`
4. `npm run format:check`
5. `npm test`
6. `npx playwright test` (when database and browser environment are running)
