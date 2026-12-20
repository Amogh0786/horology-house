import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetSession = vi.fn();
const mockReadGuestCartItems = vi.fn();
const mockFindUserCartWithItems = vi.fn();
const mockFindWatchesByIds = vi.fn();

vi.mock("@/lib/session", () => ({
  getSession: () => mockGetSession(),
  readGuestCartItems: () => mockReadGuestCartItems(),
  writeGuestCartItems: vi.fn(),
  clearGuestCartCookie: vi.fn(),
}));

vi.mock("@/repositories/cart.repository", () => ({
  findUserCartWithItems: (userId: string) => mockFindUserCartWithItems(userId),
  ensureUserCart: vi.fn(),
  findUserCartItemById: vi.fn(),
  findUserCartItemByWatch: vi.fn(),
  updateUserCartItemQuantity: vi.fn(),
  upsertUserCartItem: vi.fn(),
  deleteUserCartItem: vi.fn(),
}));

vi.mock("@/repositories/watch.repository", () => ({
  findWatchById: vi.fn(),
  findWatchesByIds: (ids: string[]) => mockFindWatchesByIds(ids),
}));

beforeEach(() => {
  vi.resetAllMocks();
  process.env.DATABASE_URL =
    "postgresql://horology:horology_local_dev@localhost:5432/horology?schema=public";
  process.env.AUTH_SECRET = "test_auth_secret_0123456789abcdef0123456789abcdef";
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit_key";
  process.env.RAZORPAY_KEY_SECRET = "rzp_test_unit_secret_phase5";
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_unit_secret_phase5";
  process.env.COD_MAX_PAISE = "2500000";
  process.env.ENABLE_CHECKOUT = "true";
  process.env.ENABLE_COD = "true";
});

describe("Phase 5 Commerce Unit Tests", () => {
  it("computes GST-inclusive tax, base, shipping, and authoritative totals accurately", async () => {
    const { calculateGstInclusiveBreakdown } = await import("@/lib/catalog");

    expect(calculateGstInclusiveBreakdown(0)).toEqual({
      basePaise: 0,
      taxPaise: 0,
      totalPaise: 0,
    });
    expect(calculateGstInclusiveBreakdown(-500)).toEqual({
      basePaise: 0,
      taxPaise: 0,
      totalPaise: 0,
    });

    // Exact 18% GST inclusive: ₹1,18,000 => ₹1,00,000 base + ₹18,000 GST
    expect(calculateGstInclusiveBreakdown(11_800_000)).toEqual({
      basePaise: 10_000_000,
      taxPaise: 1_800_000,
      totalPaise: 11_800_000,
    });

    // Rounding invariant: base + tax === total for arbitrary paise values
    for (const total of [1_800_000, 2_500_000, 5_499_900, 39_500_123]) {
      const breakdown = calculateGstInclusiveBreakdown(total);
      expect(breakdown.basePaise + breakdown.taxPaise).toBe(breakdown.totalPaise);
      expect(breakdown.taxPaise).toBeGreaterThan(0);
    }
  });

  it("calculates server-side cart totals, caps stock, excludes archived items, and snapshots unit price", async () => {
    const { getCart } = await import("@/services/cart.service");

    mockGetSession.mockResolvedValue({
      userId: "user-unit-1",
      role: "CUSTOMER",
      name: "Unit Buyer",
      email: "unit@horology.test",
      mfaEnabled: false,
      mfaVerified: false,
      sessionJti: "jti-unit-1",
    });

    mockFindUserCartWithItems.mockResolvedValue({
      id: "cart-1",
      items: [
        {
          id: "ci-1",
          quantity: 4, // exceeds stockQty=2 -> must clamp to 2 with warning
          watch: {
            id: "w-1",
            slug: "omega-seamaster",
            brand: "Omega",
            name: "Seamaster Diver 300M",
            referenceNumber: "210.30.42.20.03.001",
            sku: "OMG-SM300",
            mrpPaise: 55_000_000,
            sellingPricePaise: 50_000_000,
            stockQty: 2,
            isActive: true,
            images: [{ url: "/images/seamaster.jpg", altText: "Seamaster" }],
          },
        },
        {
          id: "ci-2",
          quantity: 1, // inactive watch -> excluded with warning
          watch: {
            id: "w-2",
            slug: "archived-piece",
            brand: "Tudor",
            name: "Archived Watch",
            referenceNumber: "M00000",
            sku: "TDR-ARCH",
            mrpPaise: 30_000_000,
            sellingPricePaise: 25_000_000,
            stockQty: 3,
            isActive: false,
            images: [],
          },
        },
      ],
    });

    const cart = await getCart();
    expect(cart.items).toHaveLength(1);
    expect(cart.itemCount).toBe(2);
    expect(cart.items[0]?.unitPricePaise).toBe(50_000_000);
    expect(cart.items[0]?.quantity).toBe(2);
    expect(cart.items[0]?.lineTotalPaise).toBe(100_000_000);
    expect(cart.shippingPaise).toBe(0);
    expect(cart.subtotalPaise).toBe(100_000_000);
    expect(cart.totalPaise).toBe(100_000_000);
    expect(cart.taxIncludedPaise).toBe(Math.round((100_000_000 * 18) / 118));
    expect(cart.warnings).toHaveLength(2);
  });

  it("snapshots authoritative watch price and ignores guest cookie mutations", async () => {
    const { getCart } = await import("@/services/cart.service");

    mockGetSession.mockResolvedValue(null);
    // Guest cookie only stores watchId & quantity; DB supplies the selling price.
    mockReadGuestCartItems.mockResolvedValue([{ watchId: "w-guest", quantity: 1 }]);
    mockFindWatchesByIds.mockResolvedValue([
      {
        id: "w-guest",
        slug: "longines-dolcevita",
        brand: "Longines",
        name: "DolceVita",
        referenceNumber: "L5.255.4.71.0",
        sku: "LNG-DV",
        mrpPaise: 15_000_000,
        sellingPricePaise: 13_500_000,
        stockQty: 5,
        isActive: true,
        images: [],
      },
    ]);

    const cart = await getCart();
    expect(cart.items[0]?.unitPricePaise).toBe(13_500_000);
    expect(cart.totalPaise).toBe(13_500_000);
    expect(cart.isAuthenticated).toBe(false);
  });

  it("validates COD policy cap boundary and rejects carts exceeding COD_MAX_PAISE", async () => {
    const { getCodPolicy, sendCodVerificationOtp } = await import("@/services/checkout.service");
    const policy = getCodPolicy();

    expect(policy.enabled).toBe(true);
    expect(policy.checkoutEnabled).toBe(true);
    expect(policy.maxPaise).toBe(2_500_000);
    expect(policy.otpTtlMinutes).toBe(5);
    expect(policy.otpMaxAttempts).toBe(3);

    // Cart total ₹25,000.01 (2,500,001 paise) exceeds ₹25,000 cap
    mockFindUserCartWithItems.mockResolvedValue({
      id: "cart-over-cap",
      items: [
        {
          id: "ci-over",
          quantity: 1,
          watch: {
            id: "w-over",
            brand: "Test",
            name: "Over Cap Piece",
            sku: "TST-OVER",
            sellingPricePaise: 2_500_001,
            stockQty: 2,
            isActive: true,
          },
        },
      ],
    });

    await expect(
      sendCodVerificationOtp({ userId: "user-over-cap", phone: "9876543210" }),
    ).rejects.toThrow(/up to/i);
  });

  it("verifies Razorpay payment and webhook HMAC signatures strictly and rejects tampering", async () => {
    const { verifyHmacSha256Hex, verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } =
      await import("@/lib/razorpay");

    const secret = "rzp_test_unit_secret_phase5";
    const orderId = "order_P5TestOrder01";
    const paymentId = "pay_P5TestPay01";
    const validHex = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validHex.toUpperCase(),
        secretOverride: secret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: `${validHex}00`,
        secretOverride: secret,
      }),
    ).toBe(false);

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: "pay_OtherId",
        razorpaySignature: validHex,
        secretOverride: secret,
      }),
    ).toBe(false);

    expect(verifyHmacSha256Hex("payload", "", secret)).toBe(false);
    expect(verifyHmacSha256Hex("payload", validHex, "")).toBe(false);

    const whSecret = "whsec_test_unit_secret_phase5";
    const body = '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1"}}}}';
    const whSig = createHmac("sha256", whSecret).update(body).digest("hex");

    expect(
      verifyRazorpayWebhookSignature({
        rawBody: body,
        signatureHeader: whSig,
        secretOverride: whSecret,
      }),
    ).toBe(true);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody: body.replace("pay_1", "pay_2"),
        signatureHeader: whSig,
        secretOverride: whSecret,
      }),
    ).toBe(false);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody: body,
        signatureHeader: "not-hex",
        secretOverride: whSecret,
      }),
    ).toBe(false);
  });
});
