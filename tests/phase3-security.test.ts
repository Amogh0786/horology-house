import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.DATABASE_URL ??=
    "postgresql://horology:horology_local_dev@localhost:5432/horology?schema=public";
  process.env.AUTH_SECRET ??= "test_auth_secret_0123456789abcdef0123456789abcdef";
  process.env.RAZORPAY_KEY_ID ??= "rzp_test_unit_key";
  process.env.RAZORPAY_KEY_SECRET ??= "rzp_test_unit_secret_12345";
  process.env.RAZORPAY_WEBHOOK_SECRET ??= "whsec_test_unit_secret_67890";
});

describe("Phase 3 Security Invariants", () => {
  it("generates and verifies RFC 6238 TOTP codes and AES-256-GCM encrypted secrets", async () => {
    const {
      computeTotpCode,
      decryptMfaSecret,
      encryptMfaSecret,
      generateTotpSecret,
      verifyTotpCode,
      createMfaVerificationProof,
      verifyMfaVerificationProof,
      createCodVerificationToken,
      verifyCodVerificationToken,
    } = await import("@/lib/totp");

    const secret = generateTotpSecret();
    const now = Date.now();
    const validCode = computeTotpCode(secret, now);
    const prevStepCode = computeTotpCode(secret, now, -1);

    expect(validCode).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, validCode, now)).toBe(true);
    expect(verifyTotpCode(secret, prevStepCode, now)).toBe(true);
    expect(verifyTotpCode(secret, "000000", now) && validCode !== "000000").toBe(false);
    expect(verifyTotpCode(secret, "12345a", now)).toBe(false);

    const encrypted = encryptMfaSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptMfaSecret(encrypted)).toBe(secret);

    const tampered = `${encrypted.slice(0, -2)}AA`;
    expect(() => decryptMfaSecret(tampered)).toThrow();

    const proof = createMfaVerificationProof("user-1", "jti-1");
    expect(verifyMfaVerificationProof(proof, "user-1", "jti-1")).toBe(true);
    expect(verifyMfaVerificationProof(proof, "user-2", "jti-1")).toBe(false);
    expect(verifyMfaVerificationProof(proof, "user-1", "jti-2")).toBe(false);

    const codToken = createCodVerificationToken({
      userId: "user-1",
      phone: "+919876543210",
      otpVerificationId: "otp-1",
    });
    expect(verifyCodVerificationToken(codToken, "user-1", "+919876543210")).toEqual({
      otpVerificationId: "otp-1",
    });
    expect(verifyCodVerificationToken(codToken, "user-1", "+919999999999")).toBeNull();
    expect(verifyCodVerificationToken(codToken, "user-2", "+919876543210")).toBeNull();
  });

  it("verifies Razorpay payment and webhook HMAC-SHA256 signatures timing-safely", async () => {
    const { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } =
      await import("@/lib/razorpay");

    const keySecret = "rzp_test_unit_secret_12345";
    const orderId = "order_PTest12345";
    const paymentId = "pay_PTest67890";
    const validSig = createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
        secretOverride: keySecret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: `${validSig.slice(0, -1)}f`,
        secretOverride: keySecret,
      }),
    ).toBe(false);

    const whSecret = "whsec_test_unit_secret_67890";
    const rawBody = JSON.stringify({ event: "payment.captured", payload: { payment: {} } });
    const whSig = createHmac("sha256", whSecret).update(rawBody).digest("hex");

    expect(
      verifyRazorpayWebhookSignature({
        rawBody,
        signatureHeader: whSig,
        secretOverride: whSecret,
      }),
    ).toBe(true);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody: `${rawBody} `,
        signatureHeader: whSig,
        secretOverride: whSecret,
      }),
    ).toBe(false);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody,
        signatureHeader: null,
        secretOverride: whSecret,
      }),
    ).toBe(false);
  });

  it("enforces separate order and payment state transitions", async () => {
    const { canTransitionOrderStatus, canTransitionPaymentStatus } =
      await import("@/lib/order-state");

    expect(canTransitionOrderStatus("PENDING_CONFIRMATION", "CONFIRMED")).toBe(true);
    expect(canTransitionOrderStatus("PENDING_CONFIRMATION", "DELIVERED")).toBe(false);
    expect(canTransitionOrderStatus("CANCELLED", "CONFIRMED")).toBe(false);

    expect(canTransitionPaymentStatus("PENDING", "PAID")).toBe(true);
    expect(canTransitionPaymentStatus("PAID", "FAILED")).toBe(false);
    expect(canTransitionPaymentStatus("PAID", "REFUND_INITIATED")).toBe(true);
    expect(canTransitionPaymentStatus("REFUNDED", "PAID")).toBe(false);
  });

  it("validates image upload MIME types using magic bytes and rejects oversized/spoofed files", async () => {
    const { MAX_IMAGE_UPLOAD_BYTES, detectImageMagicMime, validateImageUploadPayload } =
      await import("@/lib/storage");

    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webpHeader = Buffer.from("RIFF1234WEBP", "ascii");
    const spoofed = Buffer.from("<html><script>alert(1)</script></html>", "utf8");

    expect(detectImageMagicMime(jpegHeader)).toBe("image/jpeg");
    expect(detectImageMagicMime(pngHeader)).toBe("image/png");
    expect(detectImageMagicMime(webpHeader)).toBe("image/webp");
    expect(detectImageMagicMime(spoofed)).toBeNull();

    expect(validateImageUploadPayload({ declaredMime: "image/jpeg", buffer: jpegHeader })).toEqual({
      mime: "image/jpeg",
      ext: "jpg",
    });

    // Spoofed Content-Type rejected
    expect(() =>
      validateImageUploadPayload({ declaredMime: "image/jpeg", buffer: spoofed }),
    ).toThrow();

    // Declared/magic mismatch rejected
    expect(() =>
      validateImageUploadPayload({ declaredMime: "image/png", buffer: jpegHeader }),
    ).toThrow();

    // Oversized file rejected
    const oversized = Buffer.alloc(MAX_IMAGE_UPLOAD_BYTES + 1, 0xff);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    expect(() =>
      validateImageUploadPayload({ declaredMime: "image/jpeg", buffer: oversized }),
    ).toThrow();
  });

  it("rejects unknown client-supplied pricing/role fields with strict Zod schemas", async () => {
    const { registerSchema } = await import("@/validators/auth.validator");
    const { onlineCheckoutSchema, idempotencyKeySchema } =
      await import("@/validators/checkout.validator");

    const badRegister = registerSchema.safeParse({
      name: "Test User",
      email: "user@example.com",
      password: "StrongPassword123!",
      role: "ADMIN",
    });
    expect(badRegister.success).toBe(false);

    const badCheckout = onlineCheckoutSchema.safeParse({
      addressId: "11111111-1111-4111-8111-111111111111",
      totalPaise: 100, // client-supplied price must be rejected
    });
    expect(badCheckout.success).toBe(false);

    expect(idempotencyKeySchema.safeParse("short").success).toBe(false);
    expect(idempotencyKeySchema.safeParse("chk_1234567890abcdef").success).toBe(true);
  });

  it("enforces sliding-window rate limits in memory fallback mode", async () => {
    const { assertRateLimit, resetMemoryRateLimitsForTest } = await import("@/lib/rate-limit");
    resetMemoryRateLimitsForTest();

    for (let i = 0; i < 5; i += 1) {
      await assertRateLimit("cod_send_otp", "unit-test-user");
    }
    await expect(assertRateLimit("cod_send_otp", "unit-test-user")).rejects.toThrow(
      /limit reached/i,
    );
  });
});
