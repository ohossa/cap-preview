import { test, expect } from "@playwright/test";

async function open(page, query = ""){
  const errs = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto("/" + query, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.capReady === "1", null, { timeout: 45000 });
  await page.waitForFunction(() => window.__cap && window.__cap.ready, null, { timeout: 10000 });
  return errs;
}

async function type(page, value){
  const input = page.locator("#nameInput");
  await input.fill(value);
  await page.waitForTimeout(220);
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
  const state = await page.evaluate(() => ({ t: window.__cap.triangles, d: window.__cap.drawCalls, pr: window.__cap.pixelRatio }));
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
  const input = await type(page, "محمد");
  await expect(input).toHaveValue("محمد");
});

test("strips latin letters and digits", async ({ page }) => {
  await open(page);
  const input = await type(page, "Ali123محمد");
  await expect(input).toHaveValue("محمد");
});

test("character counter updates", async ({ page }) => {
  await open(page);
  await type(page, "محمد");
  await expect(page.locator("#counter")).toHaveClass(/show/);
  await expect(page.locator("#counter")).toHaveText("4 / 14");
});

test("typing creates embroidery on the wearer's left side", async ({ page }) => {
  await open(page);
  await type(page, "محمد");
  await page.waitForFunction(() => window.__cap.hasSideDecal);
  expect(await page.evaluate(() => window.__cap.sideDecalOnLeft())).toBeTruthy();
});

test("clearing the input removes the embroidery", async ({ page }) => {
  await open(page);
  await type(page, "محمد");
  await type(page, "");
  expect(await page.evaluate(() => window.__cap.hasSideDecal)).toBeFalsy();
});

test("longer names make a wider decal", async ({ page }) => {
  await open(page);
  await type(page, "علي");
  const a = await page.evaluate(() => window.__cap.decalWidth());
  await type(page, "عبدالرحمن");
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
    v: document.documentElement.clientWidth, s: document.documentElement.scrollWidth
  }));
  expect(layout.s).toBeLessThanOrEqual(layout.v);
});

test("resizing does not throw", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 700, height: 500 });
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__cap.errors)).toEqual([]);
});
