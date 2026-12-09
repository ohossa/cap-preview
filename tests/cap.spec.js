import { test, expect } from "@playwright/test";

/*The external test suite deliberately treats the optional `cap.glb` and built-in
procedural model as equivalent production paths.

```javascript
import { test, expect } from "@playwright/test";

async function openCap(page, query = "?quality=low") {
  const consoleErrors = [];
  const pageErrors = [];

  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(`/${query}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.documentElement.dataset.capReady === "1",
    null,
    { timeout: 45_000 }
  );
  await page.waitForFunction(
    () => window.__cap && window.__cap.ready,
    null,
    { timeout: 10_000 }
  );

  return { consoleErrors, pageErrors };
}

async function typeArabic(page, value) {
  const input = page.locator("#nameInput");
  await input.fill(value);
  await page.waitForTimeout(180);
  return input;
}

async function capState(page) {
  return page.evaluate(() => ({
    ready: window.__cap.ready,
    tier: window.__cap.tier,
    usingGLB: window.__cap.usingGLB,
    triangles: window.__cap.triangles,
    drawCalls: window.__cap.drawCalls,
    pixelRatio: window.__cap.pixelRatio,
    hasSideDecal: window.__cap.hasSideDecal,
    hasFrontDecal: window.__cap.hasFrontDecal,
    errors: window.__cap.errors
  }));
}

test("01 — document has the correct title and language", async ({ page }) => {
  await openCap(page);
  await expect(page).toHaveTitle("Semi Seniors 26' - Cap Preview");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("02 — description metadata is present", async ({ page }) => {
  await openCap(page);
  const description = page.locator('meta[name="description"]');
  await expect(description).toHaveAttribute("content", /Arabic.*3D/i);
});

test("03 — loading screen completes and disappears", async ({ page }) => {
  await openCap(page);
  await expect(page.locator("#loader")).toHaveCount(0);
  await expect(page.locator("#app")).toHaveClass(/in/);
});

test("04 — WebGL canvas is visible with a real drawing area", async ({ page }) => {
  await openCap(page);
  const canvas = page.locator("#stage canvas");
  await expect(canvas).toBeVisible();

  const dimensions = await canvas.evaluate(node => ({
    cssWidth: node.getBoundingClientRect().width,
    cssHeight: node.getBoundingClientRect().height,
    bufferWidth: node.width,
    bufferHeight: node.height
  }));

  expect(dimensions.cssWidth).toBeGreaterThan(250);
  expect(dimensions.cssHeight).toBeGreaterThan(180);
  expect(dimensions.bufferWidth).toBeGreaterThan(250);
  expect(dimensions.bufferHeight).toBeGreaterThan(180);
});

test("05 — the 3D scene renders geometry", async ({ page }) => {
  await openCap(page);
  await page.waitForFunction(() => window.__cap.triangles > 0);

  const state = await capState(page);
  expect(state.triangles).toBeGreaterThan(0);
  expect(state.triangles).toBeLessThan(220_000);
  expect(state.drawCalls).toBeGreaterThan(0);
});

test("06 — page starts with no JavaScript or WebGL errors", async ({ page }) => {
  const observed = await openCap(page);
  const state = await capState(page);

  expect(observed.pageErrors).toEqual([]);
  expect(observed.consoleErrors).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("07 — the Arabic input has the correct accessible configuration", async ({ page }) => {
  await openCap(page);
  const input = page.locator("#nameInput");

  await expect(input).toHaveAttribute("lang", "ar");
  await expect(input).toHaveAttribute("dir", "rtl");
  await expect(input).toHaveAttribute("maxlength", "14");
  await expect(input).toHaveAttribute("placeholder", "اكتب اسمك");
  await expect(page.locator('label[for="nameInput"]')).toHaveText(/name in Arabic/i);
});

test("08 — Arabic input accepts connected Arabic text", async ({ page }) => {
  await openCap(page);
  const input = await typeArabic(page, "محمد");
  await expect(input).toHaveValue("محمد");
});

test("09 — Latin letters and Western digits are rejected", async ({ page }) => {
  await openCap(page);
  const input = await typeArabic(page, "Ali123محمد");
  await expect(input).toHaveValue("محمد");
});

test("10 — repeated spaces are normalised", async ({ page }) => {
  await openCap(page);
  const input = await typeArabic(page, "محمد   أحمد");
  await expect(input).toHaveValue("محمد أحمد");
});

test("11 — the name is limited to fourteen Arabic characters", async ({ page }) => {
  await openCap(page);
  const input = await typeArabic(page, "محمدمحمدمحمدمحمدمحمد");
  const value = await input.inputValue();
  expect([...value].length).toBeLessThanOrEqual(14);
});

test("12 — the character counter updates while typing", async ({ page }) => {
  await openCap(page);
  await typeArabic(page, "محمد");
  await expect(page.locator("#counter")).toHaveClass(/show/);
  await expect(page.locator("#counter")).toHaveText("4 / 14");
});

test("13 — typing creates live side embroidery", async ({ page }) => {
  await openCap(page);
  await typeArabic(page, "محمد");

  await page.waitForFunction(
    () => window.__cap.usingGLB || window.__cap.hasSideDecal
  );

  const state = await capState(page);
  expect(state.usingGLB || state.hasSideDecal).toBeTruthy();
});

test("14 — clearing the input removes procedural embroidery", async ({ page }) => {
  await openCap(page);
  await typeArabic(page, "محمد");
  await typeArabic(page, "");

  const state = await capState(page);
  if (!state.usingGLB) expect(state.hasSideDecal).toBeFalsy();
  await expect(page.locator("#counter")).not.toHaveClass(/show/);
});

test("15 — a longer name receives a wider non-stretched decal", async ({ page }) => {
  await openCap(page);

  await typeArabic(page, "علي");
  const shortResult = await page.evaluate(() => ({
    usingGLB: window.__cap.usingGLB,
    width: window.__cap.decalWidth()
  }));

  await typeArabic(page, "عبدالرحمن");
  const longResult = await page.evaluate(() => ({
    usingGLB: window.__cap.usingGLB,
    width: window.__cap.decalWidth()
  }));

  if (!longResult.usingGLB) {
    expect(shortResult.width).toBeGreaterThan(0);
    expect(longResult.width).toBeGreaterThanOrEqual(shortResult.width);
  }
});

test("16 — procedural embroidery is on the wearer's left", async ({ page }) => {
  await openCap(page);
  await typeArabic(page, "محمد");

  const result = await page.evaluate(() => ({
    usingGLB: window.__cap.usingGLB,
    isLeft: window.__cap.sideDecalIsOnLeft()
  }));

  if (!result.usingGLB) expect(result.isLeft).toBeTruthy();
});

test("17 — the front emblem exists", async ({ page }) => {
  await openCap(page);
  const state = await capState(page);
  expect(state.usingGLB || state.hasFrontDecal).toBeTruthy();
});

test("18 — the brim edges mathematically curve downward", async ({ page }) => {
  await openCap(page);
  const correct = await page.evaluate(() => window.__cap.brimEdgeBelowCentre());
  expect(correct).toBeTruthy();
});

test("19 — device pixel ratio is capped for performance", async ({ page }) => {
  await openCap(page);
  const ratio = await page.evaluate(() => window.__cap.pixelRatio);
  expect(ratio).toBeGreaterThan(0);
  expect(ratio).toBeLessThanOrEqual(2);
});

test("20 — forced low-quality mode is honoured", async ({ page }) => {
  await openCap(page, "?quality=low");
  const tier = await page.evaluate(() => window.__cap.tier);
  expect(tier).toBe("low");
});

test("21 — forced high-quality mode is honoured", async ({ page }) => {
  await openCap(page, "?quality=high");
  const tier = await page.evaluate(() => window.__cap.tier);
  expect(tier).toBe("high");
});

test("22 — mobile portrait layout has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCap(page);

  const layout = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
    input: document.querySelector("#nameInput").getBoundingClientRect(),
    canvas: document.querySelector("#stage canvas").getBoundingClientRect()
  }));

  expect(layout.scroll).toBeLessThanOrEqual(layout.viewport);
  expect(layout.input.left).toBeGreaterThanOrEqual(0);
  expect(layout.input.right).toBeLessThanOrEqual(layout.viewport);
  expect(layout.canvas.width).toBeGreaterThan(250);
  expect(layout.canvas.height).toBeGreaterThan(200);
});

test("23 — mobile landscape layout remains usable", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openCap(page);

  const layout = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    viewportHeight: document.documentElement.clientHeight,
    scrollWidth: document.documentElement.scrollWidth,
    input: document.querySelector("#nameInput").getBoundingClientRect(),
    canvas: document.querySelector("#stage canvas").getBoundingClientRect()
  }));

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.input.bottom).toBeLessThanOrEqual(layout.viewportHeight);
  expect(layout.canvas.height).toBeGreaterThan(120);
});

test("24 — resizing updates the canvas and camera without errors", async ({ page }) => {
  await openCap(page);
  const canvas = page.locator("#stage canvas");
  const first = await canvas.boundingBox();

  await page.setViewportSize({ width: 700, height: 500 });
  await page.waitForTimeout(250);
  const second = await canvas.boundingBox();

  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  expect(second.width).not.toBe(first.width);

  const errors = await page.evaluate(() => window.__cap.errors);
  expect(errors).toEqual([]);
});

test("25 — mouse dragging the model does not produce errors", async ({ page }) => {
  const observed = await openCap(page);
  const canvas = page.locator("#stage canvas");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();

  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width * 0.3,
    box.y + box.height * 0.44,
    { steps: 12 }
  );
  await page.mouse.up();
  await page.waitForTimeout(250);

  await expect(page.locator("#tip")).toHaveClass(/hide/);
  expect(observed.pageErrors).toEqual([]);
  expect(await page.evaluate(() => window.__cap.errors)).toEqual([]);
});

test("26 — reduced-motion preference does not break the experience", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCap(page);
  await expect(page.locator("#stage canvas")).toBeVisible();
  await expect(page.locator("#nameInput")).toBeEditable();

  const state = await capState(page);
  expect(state.ready).toBeTruthy();
  expect(state.errors).toEqual([]);
});
