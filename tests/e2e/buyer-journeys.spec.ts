import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  cleanupE2eEntities,
  computeRazorpayPaymentSignature,
  computeTotpCode,
  createE2ePrisma,
  createPendingRazorpayOrderForUser,
  createSyntheticAdmin,
  createSyntheticBuyer,
  overrideLatestCodOtp,
} from "./helpers/db";

const E2E_PASSWORD = "E2eStrongPassword!2026";
const RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET || "rzp_test_e2e_secret_0123456789";
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_e2e_key";

test.describe("Buyer Journeys & Admin Price Snapshot Integrity", () => {
  const runTag = `e2e_${randomBytes(4).toString("hex")}`;
  const db = createE2ePrisma();
  const createdUserIds: string[] = [];
  const createdWatchIds: string[] = [];

  let buyerEmail = "";
  let buyerId = "";
  let buyerPhone = "";
  let buyerAddress!: {
    fullName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    countryCode: string;
  };
  let adminEmail = "";
  let onlineWatchId = "";
  let onlineWatchSlug = "";
  let codWatchId = "";
  let codWatchSlug = "";
  let codWatchName = "";

  test.beforeAll(async () => {
    const buyer = await createSyntheticBuyer(db.prisma, `${runTag}_b`, E2E_PASSWORD);
    const admin = await createSyntheticAdmin(db.prisma, `${runTag}_a`, E2E_PASSWORD);
    createdUserIds.push(buyer.user.id, admin.id);
    buyerEmail = buyer.user.email;
    buyerId = buyer.user.id;
    buyerPhone = buyer.phone;
    buyerAddress = {
      fullName: buyer.address.fullName,
      phone: buyer.address.phone,
      line1: buyer.address.line1,
      city: buyer.address.city,
      state: buyer.address.state,
      postalCode: buyer.address.postalCode,
      countryCode: buyer.address.countryCode,
    };
    adminEmail = admin.email;

    const onlineWatch = await db.prisma.watch.create({
      data: {
        slug: `${runTag}-chronograph-online`,
        sku: `${runTag.toUpperCase()}-ONL`,
        referenceNumber: `E2E-ONL-${runTag.slice(-4).toUpperCase()}`,
        brand: "Omega",
        name: `Chronograph E2E ${runTag.slice(-4)}`,
        description: "Synthetic timepiece for Playwright online checkout E2E verification.",
        movement: "AUTOMATIC",
        caseSizeMm: "40.0",
        strapMaterial: "STAINLESS_STEEL",
        waterResistanceM: 100,
        gender: "MENS",
        mrpPaise: 55_000_000,
        sellingPricePaise: 50_000_000,
        stockQty: 3,
        isActive: true,
        images: {
          create: [
            {
              url: "/images/cat-chronograph.jpg",
              altText: "Chronograph E2E test watch",
              isPrimary: true,
              sortOrder: 0,
            },
          ],
        },
      },
    });

    const codWatch = await db.prisma.watch.create({
      data: {
        slug: `${runTag}-field-cod`,
        sku: `${runTag.toUpperCase()}-COD`,
        referenceNumber: `E2E-COD-${runTag.slice(-4).toUpperCase()}`,
        brand: "Longines",
        name: `Field Strap E2E ${runTag.slice(-4)}`,
        description: "Synthetic timepiece priced under COD cap for Playwright E2E testing.",
        movement: "QUARTZ",
        caseSizeMm: "36.0",
        strapMaterial: "LEATHER",
        waterResistanceM: 50,
        gender: "UNISEX",
        mrpPaise: 2_200_000, // ₹22,000
        sellingPricePaise: 1_800_000, // ₹18,000 (<= ₹25,000 COD cap)
        stockQty: 4,
        isActive: true,
        images: {
          create: [
            {
              url: "/images/cat-dress.jpg",
              altText: "Field Strap E2E test watch",
              isPrimary: true,
              sortOrder: 0,
            },
          ],
        },
      },
    });

    createdWatchIds.push(onlineWatch.id, codWatch.id);
    onlineWatchId = onlineWatch.id;
    onlineWatchSlug = onlineWatch.slug;
    codWatchId = codWatch.id;
    codWatchSlug = codWatch.slug;
    codWatchName = codWatch.name;
  });

  test.afterAll(async () => {
    await cleanupE2eEntities(db.prisma, {
      userIds: createdUserIds,
      watchIds: createdWatchIds,
    });
    await db.disconnect();
  });

  test("Journey 1: Search -> filter by movement -> PDP -> cart -> mocked Razorpay checkout -> confirmation", async ({
    page,
  }) => {
    // 1. Sign in as synthetic customer.
    await page.goto("/account/sign-in?next=/");
    await page.getByLabel("Email Address").fill(buyerEmail);
    await page.getByLabel("Password").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/");

    // 2. Search watch from header search popover.
    await page.getByRole("button", { name: "Search watches and brands" }).click();
    const searchInput = page.getByRole("combobox", {
      name: "Search watches, brands, or reference numbers",
    });
    await searchInput.fill(`Chronograph E2E ${runTag.slice(-4)}`);
    await page
      .getByRole("option", { name: new RegExp(`Chronograph E2E ${runTag.slice(-4)}`) })
      .waitFor();
    await searchInput.press("Enter");
    await page.waitForURL("**/watches?q=*");

    // 3. Filter by movement (Automatic) and verify URL query param sync.
    const automaticCheckbox = page.getByRole("checkbox", { name: /Automatic/i }).first();
    await automaticCheckbox.click();
    await page.waitForURL(/movement=AUTOMATIC/);
    await expect(automaticCheckbox).toBeChecked();
    await expect(
      page.getByRole("link", { name: new RegExp(`Chronograph E2E ${runTag.slice(-4)}`) }).first(),
    ).toBeVisible();

    // 4. Register Razorpay script & order mocks BEFORE navigating to /checkout so <Script> never races.
    let expectedOrderNumber = "";
    let mockedOrderId = "";
    const mockedPaymentId = `pay_e2e_${randomBytes(5).toString("hex")}`;

    await page.route("**/api/checkout/razorpay/order", async (route) => {
      const { order, razorpayOrderId } = await createPendingRazorpayOrderForUser({
        prisma: db.prisma,
        userId: buyerId,
        watchId: onlineWatchId,
        address: buyerAddress,
      });
      expectedOrderNumber = order.orderNumber;
      mockedOrderId = razorpayOrderId;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          isReplay: false,
          order: { orderNumber: order.orderNumber },
          razorpay: {
            keyId: RAZORPAY_KEY_ID,
            orderId: razorpayOrderId,
            amountPaise: order.totalPaise,
            currency: "INR",
          },
        }),
      });
    });

    await page.route("https://checkout.razorpay.com/v1/checkout.js", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: `
          window.Razorpay = function(options) {
            this._options = options;
            this.on = function() {};
            this.open = function() {
              var payId = ${JSON.stringify(mockedPaymentId)};
              setTimeout(function() {
                options.handler({
                  razorpay_order_id: options.order_id,
                  razorpay_payment_id: payId,
                  razorpay_signature: "placeholder_replaced_in_route",
                });
              }, 20);
            };
          };
        `,
      });
    });

    await page.route("**/api/payments/razorpay/verify", async (route) => {
      const reqJson = route.request().postDataJSON() as {
        razorpayOrderId: string;
        razorpayPaymentId: string;
        razorpaySignature: string;
      };
      const validSig = computeRazorpayPaymentSignature({
        razorpayOrderId: mockedOrderId,
        razorpayPaymentId: mockedPaymentId,
        secret: RAZORPAY_SECRET,
      });
      await route.continue({
        postData: JSON.stringify({
          ...reqJson,
          razorpaySignature: validSig,
        }),
      });
    });

    // 5. Open PDP, add to cart, and proceed to checkout.
    await page
      .getByRole("link", { name: new RegExp(`Chronograph E2E ${runTag.slice(-4)}`) })
      .first()
      .click();
    await page.waitForURL(`**/watches/${onlineWatchSlug}`);
    await page.getByRole("button", { name: "Add to Bag" }).first().click();
    await expect(page.getByRole("dialog", { name: "Shopping Bag" })).toBeVisible();
    await page.getByRole("link", { name: "Proceed to Checkout" }).click();
    await page.waitForURL("**/checkout");

    await page.waitForFunction(() =>
      Boolean((window as unknown as { Razorpay?: unknown }).Razorpay),
    );
    await page.getByRole("button", { name: /Pay /i }).click();

    await page.waitForURL(/\/account\/orders\/HH-E2E-/);
    await expect(page.getByRole("heading", { name: expectedOrderNumber })).toBeVisible();
    await expect(page.getByText("Fulfillment: Confirmed")).toBeVisible();
    await expect(page.getByText("Payment: Paid")).toBeVisible();

    // Assert authoritative DB state & stock decrement (3 -> 2).
    const updatedWatch = await db.prisma.watch.findUniqueOrThrow({ where: { id: onlineWatchId } });
    expect(updatedWatch.stockQty).toBe(2);
  });

  test("Journey 2: COD + OTP order -> Admin MFA login -> price update preserves old order snapshot", async ({
    page,
  }) => {
    // 1. Ensure buyer is signed in.
    await page.goto("/account/sign-in?next=/watches/" + codWatchSlug);
    await page.getByLabel("Email Address").fill(buyerEmail);
    await page.getByLabel("Password").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(`**/watches/${codWatchSlug}`);

    // 2. Add COD-eligible watch (₹18,000 <= ₹25,000) to bag and navigate to checkout.
    await page.getByRole("button", { name: "Add to Bag" }).first().click();
    await expect(page.getByRole("dialog", { name: "Shopping Bag" })).toBeVisible();
    await page.getByRole("link", { name: "Proceed to Checkout" }).click();
    await page.waitForURL("**/checkout");

    // 3. Select Cash on Delivery and send OTP (real backend endpoint).
    await page.getByRole("radio", { name: /Cash on Delivery/i }).check();
    await page.getByRole("button", { name: "Send 6-Digit OTP" }).click();
    await expect(page.getByText(/6-digit OTP sent/i)).toBeVisible();

    // Replace the random hashed OTP in Postgres with a known code so we can test the real verify UI & API.
    const knownOtp = "482913";
    await overrideLatestCodOtp({
      prisma: db.prisma,
      userId: buyerId,
      phone: buyerPhone,
      knownOtp,
    });

    await page.getByLabel("Enter 6-digit COD OTP").fill(knownOtp);
    await page.getByRole("button", { name: "Verify OTP" }).click();
    await expect(page.getByText(/Verified \(/i)).toBeVisible();

    // 4. Confirm COD order.
    await page.getByRole("button", { name: "Confirm COD Order" }).click();
    await page.waitForURL(/\/account\/orders\/HH-/);

    const codOrderNumber = (page.url().split("/account/orders/")[1] ?? "").split("?")[0] ?? "";
    expect(codOrderNumber).toMatch(/^HH-/);
    await expect(page.getByText("Fulfillment: Pending Confirmation")).toBeVisible();
    await expect(page.getByText("Payment: Unpaid")).toBeVisible();

    // Verify original snapshot amount in UI (₹18,000).
    await expect(page.getByText("₹18,000").first()).toBeVisible();

    // 5. Sign out of buyer session.
    await page.request.post("/api/auth/logout");

    // 6. Log in as synthetic Admin and complete mandatory TOTP MFA enrollment.
    await page.goto("/account/sign-in?next=/admin");
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/admin/mfa");

    await page.getByRole("button", { name: "Generate Authenticator QR Code" }).click();
    const secretEl = page.locator("p.font-mono");
    await expect(secretEl).toBeVisible();
    const secretBase32 = (await secretEl.innerText()).trim();
    const totpCode = computeTotpCode(secretBase32);

    await page.getByLabel("6-Digit Authenticator Code").fill(totpCode);
    await page.getByRole("button", { name: "Confirm Enrollment & Enter" }).click();
    await page.waitForURL("**/admin");

    // 7. Navigate to Admin Catalog and update the watch price ₹18,000 -> ₹21,000.
    await page.getByRole("link", { name: "Catalog" }).click();
    await page.waitForURL("**/admin/catalog");
    await page.getByRole("searchbox", { name: "Search" }).fill(codWatchName);
    await page.getByRole("button", { name: "Filter" }).click();
    await page.waitForURL(/admin\/catalog\?q=/);

    const priceInput = page.getByLabel(`Selling price in rupees for ${codWatchName}`);
    await expect(priceInput).toBeVisible();
    await priceInput.fill("21000");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(/Updated Longines/i)).toBeVisible();

    // 8. Verify Admin Catalog/DB now shows ₹21,000 while historical OrderItem snapshot stayed ₹18,000.
    const updatedWatch = await db.prisma.watch.findUniqueOrThrow({ where: { id: codWatchId } });
    expect(updatedWatch.sellingPricePaise).toBe(2_100_000);

    const historicalOrder = await db.prisma.order.findUniqueOrThrow({
      where: { orderNumber: codOrderNumber },
      include: { items: true },
    });
    expect(historicalOrder.totalPaise).toBe(1_800_000);
    expect(historicalOrder.items[0]?.unitPricePaise).toBe(1_800_000);

    // 9. Verify Admin Order detail UI displays the preserved ₹18,000 snapshot.
    await page.getByRole("link", { name: "Orders & Payments" }).click();
    await page.waitForURL("**/admin/orders");
    await page.getByRole("link", { name: codOrderNumber }).click();
    await page.waitForURL(`**/admin/orders/${historicalOrder.id}`);
    await expect(page.getByText("₹18,000").first()).toBeVisible();
  });
});
