import fs from "node:fs";
import path from "node:path";
import { chromium, defineConfig, devices } from "@playwright/test";

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function resolveChromiumExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }

  const expected = chromium.executablePath();
  if (fs.existsSync(expected)) {
    return undefined;
  }

  // Fallback to any already-cached Playwright Chromium build (useful offline or when CDN is throttled)
  let revDir = path.dirname(expected);
  while (revDir !== path.dirname(revDir) && !path.basename(revDir).startsWith("chromium-")) {
    revDir = path.dirname(revDir);
  }
  if (!path.basename(revDir).startsWith("chromium-")) {
    return undefined;
  }

  const msCacheDir = path.dirname(revDir);
  const suffix = path.relative(revDir, expected);
  const candidates = fs
    .readdirSync(msCacheDir)
    .filter((entry) => entry.startsWith("chromium-"))
    .sort()
    .reverse();

  for (const dir of candidates) {
    const candidate = path.join(msCacheDir, dir, suffix);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

const executablePath = resolveChromiumExecutable();

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["html"], ["list"]] : "list",
  timeout: 60_000,
  expect: {
    timeout: 15_000
  },
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: executablePath ? "off" : "retain-on-failure"
  },
  projects: [
    {
      name: "desktop-chrome",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          ...(executablePath ? { executablePath } : {}),
          args: [
            "--enable-unsafe-swiftshader",
            "--use-gl=angle",
            "--use-angle=swiftshader"
          ]
        }
      }
    }
  ],
  webServer: {
    command: "npx vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: "pipe",
    stderr: "pipe"
  }
});
