import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { cleanupE2eEntities, createE2ePrisma, createSyntheticBuyer } from "./helpers/db";

const E2E_PASSWORD = "E2eStrongPassword!2026";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoA11yViolations(page: import("@playwright/test").Page, routeName: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const formatted = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
  }));
  expect(formatted, `WCAG violations on ${routeName}`).toEqual([]);
}

test.describe("WCAG 2.2 AA Accessibility Checks", () => {
  const runTag = `a11y_${randomBytes(4).toString("hex")}`;
  const db = createE2ePrisma();
  const createdUserIds: string[] = [];
  let buyerEmail = "";
  let pdpSlug = "";

  test.beforeAll(async () => {
    const buyer = await createSyntheticBuyer(db.prisma, runTag, E2E_PASSWORD);
    createdUserIds.push(buyer.user.id);
    buyerEmail = buyer.user.email;

    const firstWatch = await db.prisma.watch.findFirstOrThrow({
      where: { isActive: true, stockQty: { gt: 0 } },
      orderBy: { createdAt: "asc" },
      select: { slug: true },
    });
    pdpSlug = firstWatch.slug;
  });

  test.afterAll(async () => {
    await cleanupE2eEntities(db.prisma, { userIds: createdUserIds, watchIds: [] });
    await db.disconnect();
  });

  test("Home page passes axe-core WCAG 2.2 AA checks", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoA11yViolations(page, "Home (/)");
  });

  test("Catalog page passes axe-core WCAG 2.2 AA checks", async ({ page }) => {
    await page.goto("/watches");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoA11yViolations(page, "Catalog (/watches)");
  });

  test("Product Detail Page passes axe-core WCAG 2.2 AA checks", async ({ page }) => {
    await page.goto(`/watches/${pdpSlug}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add to Bag" }).first()).toBeVisible();
    await expectNoA11yViolations(page, `PDP (/watches/${pdpSlug})`);
  });

  test("Checkout page (with bag item) passes axe-core WCAG 2.2 AA checks", async ({ page }) => {
    await page.goto(`/account/sign-in?next=/watches/${pdpSlug}`);
    await page.getByLabel("Email Address").fill(buyerEmail);
    await page.getByLabel("Password").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(`**/watches/${pdpSlug}`);

    await page.getByRole("button", { name: "Add to Bag" }).first().click();
    await expect(page.getByRole("dialog", { name: "Shopping Bag" })).toBeVisible();
    await page.getByRole("link", { name: "Proceed to Checkout" }).click();
    await page.waitForURL("**/checkout");

    await expect(page.getByRole("heading", { name: "Complete Your Order" })).toBeVisible();
    await expectNoA11yViolations(page, "Checkout (/checkout)");
  });
});
