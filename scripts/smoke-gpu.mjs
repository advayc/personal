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
  const canvas = gpu.locator("canvas");
  const status = gpu.locator("[aria-live]");
  const dispatch = gpu.getByRole("button", { name: "Dispatch work to GPU" });
  const toggle = gpu.getByRole("button", { name: "Pause or resume" });
  const partial = () => status.filter({ hasText: /· [1-9]\d?\/128/ }).waitFor({ timeout: 4000 });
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
  await canvas.scrollIntoViewIfNeeded();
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

  // The last row can be visible even when the entire canvas is above the viewport.
  await page.setViewportSize({ width: 700, height: 300 });
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await canvas.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().bottom + 4, behavior: "instant" }));
  await page.waitForTimeout(200);
  assert.ok(await canvas.evaluate(el => el.getBoundingClientRect().bottom < 0));
  assert.ok(await dispatch.evaluate(el => el.getBoundingClientRect().top >= 0));
  const controlsOnly = await draws();
  await dispatch.press("Enter");
  await partial();
  await complete();
  assert.equal(await draws(), controlsOnly, "the visible readout should advance without painting offscreen");
  await page.setViewportSize({ width: 920, height: 820 });
  await canvas.scrollIntoViewIfNeeded();

  // A partially completed CPU dispatch must stop offscreen and finish on return.
  await gpu.getByRole("button", { name: "GPU: 16 cores" }).click();
  await partial();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(200);
  const paused = await status.textContent();
  assert.ok(!paused.includes("128/128"));
  await idle();
  assert.equal(await status.textContent(), paused);
  await canvas.scrollIntoViewIfNeeded();
  await complete();

  // The SVG and controls remain usable when the heat layer loses its context.
  await canvas.evaluate(el => {
    const ext = el.getContext("webgl").getExtension("WEBGL_lose_context");
    if (!ext) throw new Error("This test requires WEBGL_lose_context");
    el.addEventListener("webglcontextlost", event => {
      window.restoreGpu = () => ext.restoreContext();
      window.restoreAllowed = event.defaultPrevented;
    }, { once: true });
    ext.loseContext();
  });
  await page.waitForFunction(() => window.restoreGpu);
  assert.ok(await page.evaluate(() => window.restoreAllowed));
  const lost = await draws();
  await dispatch.click();
  await partial();
  await toggle.click();
  const manualPause = await status.textContent();
  await idle(200);
  assert.equal(await status.textContent(), manualPause);
  await toggle.click();
  await page.waitForFunction(previous =>
    document.querySelector("#gpu [aria-live]").textContent !== previous, manualPause);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gpu.locator("button[aria-label='Pause or resume']:disabled").waitFor();
  await complete();
  assert.equal(await draws(), lost, "lost WebGL context should not receive draws");
  await page.evaluate(() => window.restoreGpu());
  await painted(lost);
  assert.ok(await canvas.evaluate(el => {
    const gl = el.getContext("webgl");
    return !gl.isContextLost() && gl.getParameter(gl.CURRENT_PROGRAM) !== null;
  }));
  await idle();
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
