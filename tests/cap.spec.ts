import { expect, test, type Page } from "@playwright/test";

const REQUIRED_NODES = [
  "Crown",
  "BrimTop",
  "BrimUnder",
  "BrimEdge",
  "Button",
  "PanelSeams",
  "BrimStitching",
  "Eyelets",
  "FrontEmblem",
  "NameArea",
  "Strap",
  "Buckle"
] as const;

const REQUIRED_MATERIALS = [
  "Cap_Fabric",
  "Cap_Brim",
  "Stitch_Thread",
  "Emblem_Embroidery",
  "Name_Embroidery",
  "Buckle_Metal"
] as const;

interface ErrorTracker {
  consoleErrors: string[];
  pageErrors: string[];
  failedResponses: string[];
}

function attachErrorTracker(page: Page): ErrorTracker {
  const tracker: ErrorTracker = {
    consoleErrors: [],
    pageErrors: [],
    failedResponses: []
  };

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      tracker.consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    tracker.pageErrors.push(err.message);
  });
  page.on("requestfailed", (req) => {
    tracker.failedResponses.push(`${req.url()} (${req.failure()?.errorText ?? "failed"})`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      tracker.failedResponses.push(`${res.url()} (HTTP ${res.status()})`);
    }
  });

  return tracker;
}

async function waitForCapReady(page: Page, path = "/"): Promise<void> {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.documentElement.dataset.capReady === "1" && Boolean(window.__cap?.ready),
    { timeout: 45_000 }
  );
  // Wait for loader overlay dismissal transition (or immediate removal)
  await expect(page.locator("#loader")).toHaveCount(0, { timeout: 10_000 });
}

test.describe("Semi Seniors 26' ASU Medicine Cap Preview", () => {
  test("1. loads with English document language, expected title, and zero boot errors", async ({
    page
  }) => {
    const tracker = attachErrorTracker(page);
    await waitForCapReady(page);

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle(/Semi Seniors 26'.*ASU Medicine Cap Preview/i);

    const apiErrors = await page.evaluate(() => window.__cap?.errors ?? []);
    expect(apiErrors).toEqual([]);
    expect(tracker.consoleErrors).toEqual([]);
    expect(tracker.pageErrors).toEqual([]);
    expect(tracker.failedResponses).toEqual([]);
  });

  test('2. completes cinematic loader and sets dataset.capReady = "1" and window.__cap.ready', async ({
    page
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await page.waitForFunction(
      () => document.documentElement.dataset.capReady === "1" && window.__cap?.ready === true,
      { timeout: 45_000 }
    );

    const state = await page.evaluate(() => ({
      capReady: document.documentElement.dataset.capReady,
      apiReady: window.__cap?.ready ?? false
    }));

    expect(state.capReady).toBe("1");
    expect(state.apiReady).toBe(true);
    await expect(page.locator("#loader")).toHaveCount(0, { timeout: 10_000 });
  });

  test("3. loads real public/cap.glb with usingGLB === true and all 12 required nodes", async ({
    page
  }) => {
    await waitForCapReady(page);

    const glbInfo = await page.evaluate(() => ({
      usingGLB: window.__cap?.usingGLB ?? false,
      nodeNames: window.__cap?.nodeNames ?? []
    }));

    expect(glbInfo.usingGLB).toBe(true);
    expect(glbInfo.nodeNames).toContain("Cap_Root");
    for (const node of REQUIRED_NODES) {
      if (node === "PanelSeams") {
        const hasSeamNode =
          glbInfo.nodeNames.includes("PanelSeams") || glbInfo.nodeNames.includes("Stitching");
        expect(hasSeamNode).toBe(true);
      } else {
        expect(glbInfo.nodeNames).toContain(node);
      }
    }
  });

  test("4. contains all 6 required GLB materials", async ({ page }) => {
    await waitForCapReady(page);

    const materialNames = await page.evaluate(() => window.__cap?.materialNames ?? []);
    for (const mat of REQUIRED_MATERIALS) {
      expect(materialNames).toContain(mat);
    }
  });

  test("5. WebGL canvas renders cap with valid draw calls, triangle count, and DPR <= 2", async ({
    page
  }) => {
    await waitForCapReady(page);

    const canvas = page.locator("#stage canvas");
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(200);
    expect(box!.height).toBeGreaterThan(200);

    const renderStats = await page.evaluate(() => ({
      drawCalls: window.__cap?.drawCalls ?? 0,
      triangles: window.__cap?.triangles ?? 0,
      pixelRatio: window.__cap?.pixelRatio ?? 0
    }));

    expect(renderStats.drawCalls).toBeGreaterThan(0);
    expect(renderStats.triangles).toBeGreaterThanOrEqual(40_000);
    expect(renderStats.triangles).toBeLessThanOrEqual(76_000);
    expect(renderStats.pixelRatio).toBeGreaterThan(0);
    expect(renderStats.pixelRatio).toBeLessThanOrEqual(2);
  });

  test("6. brim curves downward at outer edges in loaded GLB geometry", async ({ page }) => {
    await waitForCapReady(page);

    const brimDownward = await page.evaluate(() => window.__cap?.brimDownward() ?? false);
    expect(brimDownward).toBe(true);
  });

  test("7. NameArea is positioned horizontally on wearer's left (+X) side with ~0.090x0.030m proportions", async ({
    page
  }) => {
    await waitForCapReady(page);

    const info = await page.evaluate(() => window.__cap?.nameAreaInfo());
    expect(info).toBeDefined();
    expect(info!.exists).toBe(true);
    expect(info!.onWearerLeft).toBe(true);
    expect(info!.centerX).toBeGreaterThan(0.075);
    expect(Math.abs(info!.centerZ)).toBeLessThanOrEqual(0.02);
    expect(info!.width).toBeGreaterThanOrEqual(0.075);
    expect(info!.width).toBeLessThanOrEqual(0.105);
    expect(info!.height).toBeGreaterThanOrEqual(0.024);
    expect(info!.height).toBeLessThanOrEqual(0.038);
    expect(info!.width / info!.height).toBeGreaterThan(2.2);
  });

  test("8. embroidery runtime CanvasTexture resolution is at least 1536x512", async ({ page }) => {
    await waitForCapReady(page);

    const info = await page.evaluate(() => window.__cap?.nameAreaInfo());
    expect(info).toBeDefined();
    expect(info!.canvasWidth).toBeGreaterThanOrEqual(1536);
    expect(info!.canvasHeight).toBeGreaterThanOrEqual(512);
    expect(info!.canvasWidth / info!.canvasHeight).toBeCloseTo(3.0, 1);
  });

  test("9. NameArea is transparent and invisible when input is blank", async ({ page }) => {
    await waitForCapReady(page);

    const nameInput = page.locator("#nameInput");
    await expect(nameInput).toHaveValue("");

    const blankState = await page.evaluate(() => {
      const api = window.__cap!;
      const info = api.nameAreaInfo();
      const samples = [0.25, 0.5, 0.75].flatMap((fx) =>
        [0.3, 0.5, 0.7].map((fy) => api.nameAlphaAt(fx, fy))
      );
      return {
        hasSideName: api.hasSideName,
        currentName: api.currentName,
        info,
        maxAlpha: Math.max(...samples)
      };
    });

    expect(blankState.hasSideName).toBe(false);
    expect(blankState.currentName).toBe("");
    expect(blankState.info.visible).toBe(false);
    expect(blankState.info.opacity).toBe(0);
    expect(blankState.maxAlpha).toBe(0);
  });

  test('10. exposes exactly one user input configured for RTL Arabic with placeholder "اكتب اسمك" and maxlength 14', async ({
    page
  }) => {
    await waitForCapReady(page);

    const inputs = page.locator("input, textarea, select");
    await expect(inputs).toHaveCount(1);

    const nameInput = page.locator("#nameInput");
    await expect(nameInput).toBeVisible();
    await expect(nameInput).toHaveAttribute("type", "text");
    await expect(nameInput).toHaveAttribute("lang", "ar");
    await expect(nameInput).toHaveAttribute("dir", "rtl");
    await expect(nameInput).toHaveAttribute("placeholder", "اكتب اسمك");
    await expect(nameInput).toHaveAttribute("maxlength", "14");

    const computedDir = await nameInput.evaluate((el) => getComputedStyle(el).direction);
    expect(computedDir).toBe("rtl");
  });

  test("11. Arabic name input and embroidery use Diwany Thuluth primary font", async ({
    page
  }) => {
    await waitForCapReady(page);

    const fontInfo = await page.evaluate(() => {
      const el = document.getElementById("nameInput")!;
      const style = getComputedStyle(el);
      return {
        fontFamily: style.fontFamily,
        fontWeight: style.fontWeight,
        diwanyPlaceholderLoaded: document.fonts.check('400 24px "Diwany Thuluth"', "اكتب اسمك"),
        diwanyArabicLoaded: document.fonts.check('400 24px "Diwany Thuluth"', "أحمد"),
        arefLoaded: document.fonts.check('700 24px "Aref Ruqaa"', "اكتب اسمك"),
        rakkasLoaded: document.fonts.check('400 24px "Rakkas"', "اكتب اسمك")
      };
    });

    const lowerFamily = fontInfo.fontFamily.toLowerCase();
    expect(lowerFamily).toContain("diwany thuluth");
    expect(lowerFamily).toContain("aref ruqaa");
    expect(lowerFamily).toContain("rakkas");
    expect(lowerFamily.indexOf("diwany thuluth")).toBeLessThan(lowerFamily.indexOf("aref ruqaa"));
    expect(lowerFamily.indexOf("diwany thuluth")).toBeLessThan(lowerFamily.indexOf("rakkas"));
    expect(Number(fontInfo.fontWeight)).toBeGreaterThanOrEqual(400);
    expect(fontInfo.diwanyPlaceholderLoaded).toBe(true);
    expect(fontInfo.diwanyArabicLoaded).toBe(true);
    expect(fontInfo.arefLoaded).toBe(true);
    expect(fontInfo.rakkasLoaded).toBe(true);
  });

  test("12. accepts Arabic text and renders raised embroidery onto NameArea", async ({ page }) => {
    await waitForCapReady(page);

    await page.evaluate(() => window.__cap?.focusSide("left"));
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    );
    const canvas = page.locator("#stage canvas");
    const blankShot = await canvas.screenshot();

    const nameInput = page.locator("#nameInput");
    await nameInput.fill("أحمد");
    await page.waitForTimeout(120);
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    );

    const renderedState = await page.evaluate(() => {
      const api = window.__cap!;
      const info = api.nameAreaInfo();
      let maxAlpha = 0;
      for (let fx = 0.2; fx <= 0.8; fx += 0.05) {
        for (let fy = 0.25; fy <= 0.75; fy += 0.05) {
          maxAlpha = Math.max(maxAlpha, api.nameAlphaAt(fx, fy));
        }
      }
      return {
        hasSideName: api.hasSideName,
        currentName: api.currentName,
        info,
        maxAlpha
      };
    });

    expect(renderedState.hasSideName).toBe(true);
    expect(renderedState.currentName).toBe("أحمد");
    expect(renderedState.info.visible).toBe(true);
    expect(renderedState.info.opacity).toBe(1);
    expect(renderedState.maxAlpha).toBeGreaterThan(150);

    const arabicShot = await canvas.screenshot();
    expect(Buffer.compare(blankShot, arabicShot)).not.toBe(0);
  });

  test("13. preserves Arabic spaces between words", async ({ page }) => {
    await waitForCapReady(page);

    const nameInput = page.locator("#nameInput");
    await nameInput.fill("محمد علي");

    await expect(nameInput).toHaveValue("محمد علي");
    const state = await page.evaluate(() => ({
      currentName: window.__cap?.currentName,
      hasSideName: window.__cap?.hasSideName,
      trailingSpacePreserved: window.__cap?.sanitize("محمد ") === "محمد ",
      doubleSpaceCollapsed: window.__cap?.sanitize("محمد   علي") === "محمد علي"
    }));

    expect(state.currentName).toBe("محمد علي");
    expect(state.hasSideName).toBe(true);
    expect(state.trailingSpacePreserved).toBe(true);
    expect(state.doubleSpaceCollapsed).toBe(true);
  });

  test("14. strips Latin letters, ASCII digits, and Arabic-Indic digits", async ({ page }) => {
    await waitForCapReady(page);

    const nameInput = page.locator("#nameInput");

    await nameInput.fill("Omar123أحمد٤٥٦789Test");
    await expect(nameInput).toHaveValue("أحمد");
    expect(await page.evaluate(() => window.__cap?.currentName)).toBe("أحمد");

    await nameInput.fill("محمد2علي");
    await expect(nameInput).toHaveValue("محمدعلي");
    expect(await page.evaluate(() => window.__cap?.currentName)).toBe("محمدعلي");

    await nameInput.fill("ABCxyz0123456789٠١٢٣٤٥٦٧٨٩");
    await expect(nameInput).toHaveValue("");
    const emptyCheck = await page.evaluate(() => ({
      currentName: window.__cap?.currentName,
      hasSideName: window.__cap?.hasSideName
    }));
    expect(emptyCheck.currentName).toBe("");
    expect(emptyCheck.hasSideName).toBe(false);
  });

  test("15. enforces 14-Arabic-character maximum limit", async ({ page }) => {
    await waitForCapReady(page);

    const twentyArabicChars = "ابتثجحخدذرزسشصضطظعغف";
    const expectedFourteen = Array.from(twentyArabicChars).slice(0, 14).join("");

    const nameInput = page.locator("#nameInput");
    await nameInput.click();
    await nameInput.pressSequentially(twentyArabicChars);

    await expect(nameInput).toHaveValue(expectedFourteen);

    // Also verify sanitizer enforces 14-char limit if longer raw string is pasted/injected
    const sanitizedResult = await page.evaluate((raw) => {
      const api = window.__cap!;
      api.setName(raw);
      return {
        sanitized: api.sanitize(raw),
        currentName: api.currentName,
        inputVal: (document.getElementById("nameInput") as HTMLInputElement).value
      };
    }, "أحمد محمد محمود عبد");

    expect(Array.from(sanitizedResult.sanitized).length).toBe(14);
    expect(Array.from(sanitizedResult.currentName).length).toBe(14);
    expect(Array.from(sanitizedResult.inputVal).length).toBe(14);
  });

  test("16. clearing the Arabic input restores NameArea transparency", async ({ page }) => {
    await waitForCapReady(page);

    await page.evaluate(() => window.__cap?.focusSide("left"));
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    );
    const canvas = page.locator("#stage canvas");
    const nameInput = page.locator("#nameInput");

    await nameInput.fill("سارة");
    await page.waitForTimeout(100);
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    );
    const withNameShot = await canvas.screenshot();

    const visibleBeforeClear = await page.evaluate(() => {
      const info = window.__cap!.nameAreaInfo();
      return { visible: info.visible, opacity: info.opacity, hasSideName: window.__cap!.hasSideName };
    });
    expect(visibleBeforeClear).toEqual({ visible: true, opacity: 1, hasSideName: true });

    await nameInput.fill("");
    await page.waitForTimeout(100);
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    );
    const clearedShot = await canvas.screenshot();

    const clearedState = await page.evaluate(() => {
      const api = window.__cap!;
      const info = api.nameAreaInfo();
      const samples = [0.25, 0.5, 0.75].flatMap((fx) =>
        [0.3, 0.5, 0.7].map((fy) => api.nameAlphaAt(fx, fy))
      );
      return {
        hasSideName: api.hasSideName,
        currentName: api.currentName,
        visible: info.visible,
        opacity: info.opacity,
        maxAlpha: Math.max(...samples)
      };
    });

    expect(clearedState).toEqual({
      hasSideName: false,
      currentName: "",
      visible: false,
      opacity: 0,
      maxAlpha: 0
    });
    expect(Buffer.compare(withNameShot, clearedShot)).not.toBe(0);
  });

  test("17. excludes all prohibited UI elements and removed text (no counter, no download, no WhatsApp, no price, no deadline, no size selector, no right-side chip)", async ({
    page
  }) => {
    await waitForCapReady(page);

    const domAudit = await page.evaluate(() => {
      const bodyText = document.body.innerText;
      const htmlLower = document.documentElement.innerHTML.toLowerCase();

      return {
        bodyText,
        hasCounterId: Boolean(document.getElementById("counter")),
        hasCounterRatio: /\b\d+\s*\/\s*14\b/.test(bodyText),
        hasSelect: document.querySelectorAll("select").length > 0,
        hasLinks: document.querySelectorAll("a").length > 0,
        visibleButtons: Array.from(document.querySelectorAll("button")).filter((btn) => {
          const style = getComputedStyle(btn);
          return !btn.hidden && style.display !== "none" && style.visibility !== "hidden";
        }).length,
        forbiddenMatches: [
          /\bdownload\b/i,
          /\bpng\b/i,
          /\bwhatsapp\b/i,
          /wa\.me/i,
          /\border\b/i,
          /\bprice\b/i,
          /\begp\b/i,
          /\bdeadline\b/i,
          /\bsize\b/i,
          /your name appears on the right/i,
          /appears on the right/i
        ]
          .filter((re) => re.test(bodyText) || re.test(htmlLower))
          .map((re) => re.source)
      };
    });

    expect(domAudit.hasCounterId).toBe(false);
    expect(domAudit.hasCounterRatio).toBe(false);
    expect(domAudit.hasSelect).toBe(false);
    expect(domAudit.hasLinks).toBe(false);
    expect(domAudit.visibleButtons).toBe(0);
    expect(domAudit.forbiddenMatches).toEqual([]);
  });

  test("18. surrounding UI is English-only with no stray marketing sections or extra forms", async ({
    page
  }) => {
    await waitForCapReady(page);

    const uiCheck = await page.evaluate(() => {
      const formsCount = document.querySelectorAll("form").length;
      const footerCount = document.querySelectorAll("footer").length;
      const sectionCount = document.querySelectorAll("section, article").length;
      const headerText = document.querySelector("header")?.textContent ?? "";

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nonEnglishTexts: string[] = [];
      let current = walker.nextNode();
      while (current) {
        const text = (current.textContent ?? "").trim();
        if (text && /[\u0600-\u06FF]/.test(text)) {
          nonEnglishTexts.push(text);
        }
        current = walker.nextNode();
      }

      return {
        formsCount,
        footerCount,
        sectionCount,
        headerText,
        nonEnglishTexts
      };
    });

    expect(uiCheck.formsCount).toBe(0);
    expect(uiCheck.footerCount).toBe(0);
    expect(uiCheck.sectionCount).toBe(0);
    expect(uiCheck.headerText).toContain("Semi Seniors 26'");
    expect(uiCheck.headerText).toContain("ASU Medicine Cap Preview");
    expect(uiCheck.headerText).toContain("Ain Shams University");
    expect(uiCheck.nonEnglishTexts).toEqual([]);
  });

  test("19. supports ?debug=1, ?quality=low, and ?quality=high URL parameters", async ({
    page
  }) => {
    await waitForCapReady(page, "/");
    await expect(page.locator("#debugHud")).toBeHidden();

    await waitForCapReady(page, "/?debug=1");
    const debugHud = page.locator("#debugHud");
    await expect(debugHud).toBeVisible();
    const hudText = await debugHud.innerText();
    expect(hudText).toContain("fps:");
    expect(hudText).toContain("quality:");
    expect(hudText).toContain("usingGLB: true");
    expect(hudText).toContain("draw calls:");
    expect(hudText).toContain("triangles:");
    expect(hudText).toContain("NameArea:");

    await waitForCapReady(page, "/?quality=low");
    const lowTier = await page.evaluate(() => ({
      tier: window.__cap?.tier,
      pixelRatio: window.__cap?.pixelRatio ?? 99
    }));
    expect(lowTier.tier).toBe("low");
    expect(lowTier.pixelRatio).toBeLessThanOrEqual(1.25);

    await waitForCapReady(page, "/?quality=high");
    const highTier = await page.evaluate(() => ({
      tier: window.__cap?.tier,
      pixelRatio: window.__cap?.pixelRatio ?? 99
    }));
    expect(highTier.tier).toBe("high");
    expect(highTier.pixelRatio).toBeLessThanOrEqual(2);
  });

  test("20. responsive 360px mobile portrait layout and viewport resizing have zero horizontal overflow and zero errors", async ({
    page
  }) => {
    const tracker = attachErrorTracker(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await waitForCapReady(page);

    const checkLayout = async () => {
      return page.evaluate(() => {
        const doc = document.documentElement;
        const input = document.getElementById("nameInput")!.getBoundingClientRect();
        const canvas = document.querySelector("#stage canvas")!.getBoundingClientRect();
        return {
          scrollWidth: doc.scrollWidth,
          clientWidth: doc.clientWidth,
          inputLeft: input.left,
          inputRight: input.right,
          inputBottom: input.bottom,
          inputHeight: input.height,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
          viewportHeight: window.innerHeight
        };
      });
    };

    const mobileLayout = await checkLayout();
    expect(mobileLayout.scrollWidth).toBeLessThanOrEqual(mobileLayout.clientWidth);
    expect(mobileLayout.inputLeft).toBeGreaterThanOrEqual(0);
    expect(mobileLayout.inputRight).toBeLessThanOrEqual(360);
    expect(mobileLayout.inputBottom).toBeLessThanOrEqual(mobileLayout.viewportHeight);
    expect(mobileLayout.inputHeight).toBeGreaterThanOrEqual(44);
    expect(mobileLayout.canvasWidth).toBeGreaterThan(240);
    expect(mobileLayout.canvasHeight).toBeGreaterThan(240);
    await expect(page.locator("#rotateHint")).toBeHidden();

    // Type Arabic name on mobile and confirm zero overflow
    await page.locator("#nameInput").fill("يوسف");
    const afterInput = await checkLayout();
    expect(afterInput.scrollWidth).toBeLessThanOrEqual(afterInput.clientWidth);
    expect(await page.evaluate(() => window.__cap?.hasSideName)).toBe(true);

    // Resize through tablet & desktop
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 1280, height: 800 }
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(150);
      const layout = await checkLayout();
      expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
      expect(layout.canvasWidth).toBeGreaterThan(300);
      expect(layout.canvasHeight).toBeGreaterThan(300);
    }

    const apiErrors = await page.evaluate(() => window.__cap?.errors ?? []);
    expect(apiErrors).toEqual([]);
    expect(tracker.consoleErrors).toEqual([]);
    expect(tracker.pageErrors).toEqual([]);
    expect(tracker.failedResponses).toEqual([]);
  });
});
