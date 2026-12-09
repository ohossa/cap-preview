import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const QA_DIR = path.join(ROOT_DIR, "docs", "qa");

const CHROMIUM_ARGS = [
  "--enable-unsafe-swiftshader",
  "--use-gl=angle",
  "--use-angle=swiftshader"
];

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const expected = chromium.executablePath();
  if (fs.existsSync(expected)) {
    return undefined;
  }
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

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close(() => reject(new Error("Could not allocate free port")));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return;
      }
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function waitForReady(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.documentElement.dataset.capReady === "1" && window.__cap?.ready === true,
    { timeout: 45_000 }
  );
  await page.waitForFunction(() => !document.getElementById("loader"), { timeout: 10_000 });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
}

async function settleFrame(page, ms = 220) {
  await page.waitForTimeout(ms);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
}

async function main() {
  fs.mkdirSync(QA_DIR, { recursive: true });

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const viteBin = path.join(ROOT_DIR, "node_modules", ".bin", "vite");

  const server = spawn(
    viteBin,
    ["preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    {
      cwd: ROOT_DIR,
      stdio: ["ignore", "pipe", "pipe"]
    }
  );

  let serverLogs = "";
  server.stdout.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });

  let browser;
  try {
    await waitForServer(baseUrl);

    const executablePath = resolveChromiumExecutable();
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      args: CHROMIUM_ARGS
    });

    const errors = [];
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1
    });
    const page = await context.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on("pageerror", (err) => {
      errors.push(`pageerror: ${err.message}`);
    });

    await waitForReady(page, `${baseUrl}/`);

    // 01: Hero 3/4 view with Arabic name rendered
    await page.locator("#nameInput").fill("أحمد");
    await page.evaluate(() => window.__cap?.focusSide("hero"));
    await settleFrame(page);
    await page.screenshot({ path: path.join(QA_DIR, "01-hero-3q.png") });

    // 02: Front emblem close-up angle
    await page.evaluate(() => window.__cap?.focusSide("front"));
    await settleFrame(page);
    await page.screenshot({ path: path.join(QA_DIR, "02-front-emblem.png") });

    // 03: Wearer's left (+X) side when input is blank
    await page.locator("#nameInput").fill("");
    await page.evaluate(() => window.__cap?.focusSide("left"));
    await settleFrame(page);
    await page.screenshot({ path: path.join(QA_DIR, "03-side-left-blank.png") });

    // 04: Wearer's left (+X) side with Arabic name embroidered horizontally
    await page.locator("#nameInput").fill("محمد علي");
    await page.evaluate(() => window.__cap?.focusSide("left"));
    await settleFrame(page);
    await page.screenshot({ path: path.join(QA_DIR, "04-side-left-arabic.png") });

    // 05: Rear (-Z) strap & metal buckle view
    await page.evaluate(() => window.__cap?.focusSide("back"));
    await settleFrame(page);
    await page.screenshot({ path: path.join(QA_DIR, "05-back-strap-buckle.png") });

    // 06: 360x640 mobile portrait view
    const mobileCtx = await browser.newContext({
      viewport: { width: 360, height: 640 },
      deviceScaleFactor: 2
    });
    const mobilePage = await mobileCtx.newPage();
    mobilePage.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(`mobile console.error: ${msg.text()}`);
      }
    });
    mobilePage.on("pageerror", (err) => {
      errors.push(`mobile pageerror: ${err.message}`);
    });
    await waitForReady(mobilePage, `${baseUrl}/`);
    await mobilePage.locator("#nameInput").fill("أحمد");
    await mobilePage.evaluate(() => window.__cap?.focusSide("hero"));
    await settleFrame(mobilePage);
    await mobilePage.screenshot({ path: path.join(QA_DIR, "06-mobile-360.png") });
    await mobileCtx.close();

    // 07: Desktop view with ?debug=1 HUD active
    await waitForReady(page, `${baseUrl}/?debug=1`);
    await page.locator("#nameInput").fill("أحمد");
    await page.evaluate(() => window.__cap?.focusSide("hero"));
    await settleFrame(page, 600);
    await page.screenshot({ path: path.join(QA_DIR, "07-debug-hud.png") });

    await context.close();

    if (errors.length > 0) {
      throw new Error(`Errors encountered during QA capture:\n${errors.join("\n")}`);
    }

    const captured = fs
      .readdirSync(QA_DIR)
      .filter((f) => f.endsWith(".png"))
      .sort()
      .map((f) => `docs/qa/${f}`);
    console.log("Captured QA screenshots:\n" + captured.join("\n"));
  } catch (err) {
    console.error(serverLogs);
    throw err;
  } finally {
    if (browser) {
      await browser.close();
    }
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
