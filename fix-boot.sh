#!/usr/bin/env bash
set -euo pipefail

echo "==> Installing local three.js and Playwright deps"
npm pkg set dependencies.three="0.184.0"
npm pkg set devDependencies."@playwright/test"="^1.49.0"
npm pkg set devDependencies.serve="^14.2.4"
npm pkg set scripts.vendor="node scripts/prepare-vendor.mjs"
npm pkg set scripts.postinstall="node scripts/prepare-vendor.mjs"
npm pkg set scripts.test="playwright test --project=desktop-chrome"
npm install

mkdir -p scripts vendor tests .github/workflows

cat > scripts/prepare-vendor.mjs <<'EOF'
import { mkdirSync, copyFileSync } from "node:fs";
import { dirname } from "node:path";

const files = [
  ["node_modules/three/build/three.module.js", "vendor/three.module.js"],
  ["node_modules/three/examples/jsm/controls/OrbitControls.js", "vendor/controls/OrbitControls.js"],
  ["node_modules/three/examples/jsm/geometries/DecalGeometry.js", "vendor/geometries/DecalGeometry.js"],
  ["node_modules/three/examples/jsm/environments/RoomEnvironment.js", "vendor/environments/RoomEnvironment.js"]
];

for (const [from, to] of files) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

console.log("Vendor files copied.");
EOF

node scripts/prepare-vendor.mjs

echo "==> Patching import map to use local vendor files"
python3 - <<'PY'
from pathlib import Path
p = Path("index.html")
s = p.read_text()

start = s.find('<script type="importmap">')
end = s.find('</script>', start)
if start == -1 or end == -1:
    raise SystemExit("importmap not found")

new = '''<script type="importmap">
{"imports":{
  "three":"./vendor/three.module.js",
  "three/addons/":"./vendor/"
}}
</script>'''

s = s[:start] + new + s[end + len("</script>"):]
p.write_text(s)
PY

echo "==> Adding hard boot timeout diagnostics to index.html"
python3 - <<'PY'
from pathlib import Path
p = Path("index.html")
s = p.read_text()

needle = 'window.addEventListener("unhandledrejection", e => window.__capErrors.push(String(e.reason && e.reason.message || e.reason || "rejection")));'
insert = r'''
setTimeout(() => {
  if (document.documentElement.dataset.capReady !== "1") {
    console.error("[cap-preview] boot timeout", window.__capErrors);
    document.documentElement.dataset.capBootTimeout = "1";
    if (typeof showError === "function") showError();
  }
}, 30000);
'''
if needle in s and "capBootTimeout" not in s:
    s = s.replace(needle, needle + "\n" + insert)

p.write_text(s)
PY

echo "==> Rewriting Playwright config with Chromium WebGL flags"
cat > playwright.config.js <<'EOF'
import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["html"], ["list"]] : "list",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },
  projects: [
    {
      name: "desktop-chrome",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: [
            "--use-gl=swiftshader",
            "--enable-unsafe-swiftshader",
            "--ignore-gpu-blocklist",
            "--enable-webgl",
            "--enable-webgl2",
            "--disable-dev-shm-usage"
          ]
        }
      }
    }
  ],
  webServer: {
    command: `npx serve . -p ${PORT} --no-clipboard`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000
  }
});
EOF

echo "==> Rewriting tests with diagnostics instead of silent timeout"
cat > tests/cap.spec.js <<'EOF'
import { test, expect } from "@playwright/test";

async function open(page, query = "?quality=low"){
  const errs = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => {
    if (m.type() === "error") errs.push(m.text());
  });

  await page.goto("/" + query, { waitUntil: "domcontentloaded" });

  try {
    await page.waitForFunction(
      () => document.documentElement.dataset.capReady === "1",
      null,
      { timeout: 60_000 }
    );
  } catch (e) {
    const diag = await page.evaluate(() => ({
      title: document.title,
      ready: document.documentElement.dataset.capReady || null,
      error: document.documentElement.dataset.capError || null,
      bootTimeout: document.documentElement.dataset.capBootTimeout || null,
      loaderText: document.querySelector("#loader")?.innerText || null,
      cap: window.__cap ? {
        progress: window.__cap.progress,
        tier: window.__cap.tier,
        triangles: window.__cap.triangles,
        errors: window.__cap.errors
      } : null,
      scriptCount: [...document.scripts].length,
      canvasCount: document.querySelectorAll("canvas").length
    }));
    throw new Error("Cap did not become ready. Diagnostics:\n" + JSON.stringify(diag, null, 2) + "\nConsole/page errors:\n" + errs.join("\n"));
  }

  await page.waitForFunction(
    () => window.__cap && window.__cap.ready,
    null,
    { timeout: 10_000 }
  );

  return errs;
}

async function typeArabic(page, value){
  const input = page.locator("#nameInput");
  await input.fill(value);
  await page.waitForTimeout(250);
  return input;
}

test("loads with correct title and language", async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle(/Semi Seniors 26/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("loader completes and the app appears", async ({ page }) => {
  await open(page);
  await expect(page.locator("#loader")).toHaveCount(0);
  await expect(page.locator("#app")).toHaveClass(/in/);
});

test("WebGL canvas renders the cap", async ({ page }) => {
  await open(page);
  const canvas = page.locator("#stage canvas");
  await expect(canvas).toBeVisible();
  const state = await page.evaluate(() => ({
    t: window.__cap.triangles,
    d: window.__cap.drawCalls,
    pr: window.__cap.pixelRatio
  }));
  expect(state.t).toBeGreaterThan(0);
  expect(state.d).toBeGreaterThan(0);
  expect(state.pr).toBeLessThanOrEqual(2.01);
});

test("no runtime errors during boot", async ({ page }) => {
  const errs = await open(page);
  expect(errs).toEqual([]);
  expect(await page.evaluate(() => window.__cap.errors)).toEqual([]);
});

test("input is RTL, Arabic, limited to 14 characters", async ({ page }) => {
  await open(page);
  const input = page.locator("#nameInput");
  await expect(input).toHaveAttribute("dir", "rtl");
  await expect(input).toHaveAttribute("lang", "ar");
  await expect(input).toHaveAttribute("maxlength", "14");
});

test("accepts Arabic text", async ({ page }) => {
  await open(page);
  const input = await typeArabic(page, "محمد");
  await expect(input).toHaveValue("محمد");
});

test("strips latin letters and digits", async ({ page }) => {
  await open(page);
  const input = await typeArabic(page, "Ali123محمد");
  await expect(input).toHaveValue("محمد");
});

test("character counter updates", async ({ page }) => {
  await open(page);
  await typeArabic(page, "محمد");
  await expect(page.locator("#counter")).toHaveClass(/show/);
  await expect(page.locator("#counter")).toHaveText("4 / 14");
});

test("typing creates embroidery on the wearer's left side", async ({ page }) => {
  await open(page);
  await typeArabic(page, "محمد");
  await page.waitForFunction(() => window.__cap.hasSideDecal);
  expect(await page.evaluate(() => window.__cap.sideDecalOnLeft())).toBeTruthy();
});

test("clearing the input removes the embroidery", async ({ page }) => {
  await open(page);
  await typeArabic(page, "محمد");
  await typeArabic(page, "");
  expect(await page.evaluate(() => window.__cap.hasSideDecal)).toBeFalsy();
});

test("longer names make a wider decal", async ({ page }) => {
  await open(page);
  await typeArabic(page, "علي");
  const a = await page.evaluate(() => window.__cap.decalWidth());
  await typeArabic(page, "عبدالرحمن");
  const b = await page.evaluate(() => window.__cap.decalWidth());
  expect(b).toBeGreaterThanOrEqual(a);
});

test("the brim mathematically curves downward at the edges", async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.__cap.brimDownward())).toBeTruthy();
});

test("quality can be forced to low", async ({ page }) => {
  await open(page, "?quality=low");
  expect(await page.evaluate(() => window.__cap.tier)).toBe("low");
});

test("mobile portrait has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const layout = await page.evaluate(() => ({
    v: document.documentElement.clientWidth,
    s: document.documentElement.scrollWidth
  }));
  expect(layout.s).toBeLessThanOrEqual(layout.v);
});

test("resizing does not throw", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 700, height: 500 });
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__cap.errors)).toEqual([]);
});
EOF

echo "==> Patching GitHub Actions"
cat > .github/workflows/tests.yml <<'EOF'
name: Browser tests

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: tests-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 20

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm

      - run: npm ci

      - run: npx playwright install --with-deps chromium

      - run: npm test

      - if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 14
EOF

cat > .github/workflows/pages.yml <<'EOF'
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: github-pages
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 20

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm

      - run: npm ci

      - run: npx playwright install --with-deps chromium

      - run: npm test

  deploy:
    needs: test
    runs-on: ubuntu-latest

    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm

      - run: npm ci

      - uses: actions/configure-pages@v5

      - name: Assemble site
        run: |
          mkdir -p _site
          cp index.html _site/
          cp 404.html _site/
          cp robots.txt _site/
          cp .nojekyll _site/
          cp -R vendor _site/vendor
          if [ -f cap.glb ]; then cp cap.glb _site/; fi

      - uses: actions/upload-pages-artifact@v3
        with:
          path: _site

      - id: deployment
        uses: actions/deploy-pages@v4
EOF

echo "==> Ensuring lockfile exists"
npm install

echo "==> Running tests"
npm test

echo "==> Commit and push"
git add index.html package.json package-lock.json playwright.config.js tests/cap.spec.js scripts/prepare-vendor.mjs vendor .github/workflows/tests.yml .github/workflows/pages.yml
git commit -m "fix boot reliability and local three vendor" || true
git push

echo "==> Done. Check the Actions tab."
