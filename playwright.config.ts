import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? "3100");
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]]
    : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `npx next dev -p ${PORT}`,
        url: `${baseURL}/api/health`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          ...process.env,
          NODE_ENV: "development",
          NEXT_PUBLIC_APP_URL: baseURL,
          SMS_PROVIDER: "console_dev",
          RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || "rzp_test_e2e_key",
          RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || "rzp_test_e2e_secret_0123456789",
          RAZORPAY_WEBHOOK_SECRET:
            process.env.RAZORPAY_WEBHOOK_SECRET || "whsec_test_e2e_secret_0123456789",
          ENABLE_CHECKOUT: "true",
          ENABLE_COD: "true",
          COD_MAX_PAISE: "2500000",
          ADMIN_REQUIRE_MFA: "true",
        },
      },
});
