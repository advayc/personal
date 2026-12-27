// Run against a local production build with Playwright and a WebGL-capable browser.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 3 });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 204 });
    return route.continue();
  });
  await page.addInitScript(() => {
    window.gpuDraws = 0;
    const draw = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      if (this.canvas.closest("#gpu")) window.gpuDraws++;
      return draw.apply(this, args);
    };
  });

  const gpu = page.locator("#gpu");
  const status = gpu.locator("[aria-live]");
  const dispatch = gpu.getByRole("button", { name: "Dispatch work to GPU" });
  const draws = () => page.evaluate(() => window.gpuDraws);
  const painted = after => page.waitForFunction(n => window.gpuDraws > n, after);
  const complete = () => page.waitForFunction(() =>
    document.querySelector("#gpu [aria-live]").textContent.includes("128/128"));
  const idle = async (ms = 500) => {
    const before = await draws();
    await page.waitForTimeout(ms);
    assert.equal(await draws(), before, "idle GPU should not draw");
  };

  await page.goto(origin + "/systems#gpu");
  await gpu.locator("canvas").scrollIntoViewIfNeeded();
  await painted(0);
  await page.waitForTimeout(400);
  await idle(1750);
  const initial = await draws();
  await dispatch.click();
  await complete();
  const finished = await draws();
  assert.ok(finished > initial, "dispatch should animate");
  await page.waitForTimeout(1750);
  await idle(1750);
  const settled = await draws();
  console.log({ initial, dispatch: finished - initial, fade: settled - finished });

  await page.setViewportSize({ width: 920, height: 820 });
  await painted(settled);
  await idle();

  // A partially completed CPU dispatch must stop offscreen and finish on return.
  await gpu.getByRole("button", { name: "GPU: 16 cores" }).click();
  await status.filter({ hasText: /· [1-9]\d?\/128/ }).waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(200);
  const paused = await status.textContent();
  assert.ok(!paused.includes("128/128"));
  await idle();
  assert.equal(await status.textContent(), paused);
  await gpu.locator("canvas").scrollIntoViewIfNeeded();
  await complete();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await gpu.locator("button[aria-label='Pause or resume']:disabled").waitFor();
  // Let the motion preference repaint before measuring the reset and dispatch separately.
  await page.waitForTimeout(150);
  const beforeReset = await draws();
  await gpu.locator("[role=img]").press("r");
  await status.filter({ hasText: "0/128" }).waitFor();
  await painted(beforeReset);
  const reset = await draws();
  await dispatch.click();
  await complete();
  await painted(reset);
  await idle();
} finally {
  await browser.close();
}
