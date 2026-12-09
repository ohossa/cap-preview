import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["html"], ["list"]] : "list",
  globalTimeout: 30 * 60 * 1000,
  timeout: 60 * 1000,
  expect: { timeout: 15 * 1000 },

  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },

  projects: [
    { name: "desktop-chrome",  use: { ...devices["Desktop Chrome"] } },
    { name: "desktop-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "desktop-safari",  use: { ...devices["Desktop Safari"] } },
    { name: "mobile-android",  use: { ...devices["Pixel 7"] } },
    { name: "mobile-ios",      use: { ...devices["iPhone 14"] } }
  ],

  webServer: {
    command: `npx serve . -p ${PORT} --no-clipboard`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60 * 1000
  }
});
