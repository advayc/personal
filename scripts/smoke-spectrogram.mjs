// Run against a local production build. Only synthetic PCM reaches the plot.
import assert from "node:assert/strict";
import { runBrowserSmoke } from "./browser-smoke.mjs";

function excerpt(impulse) {
  const wav = Buffer.alloc(44 + 4410 * 2);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(44100, 24);
  wav.writeUInt32LE(88200, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  if (impulse) wav.writeInt16LE(32767, 44);
  return wav;
}

await runBrowserSmoke(async (browser, origin) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1.5,
    extraHTTPHeaders: { DNT: "1" }, serviceWorkers: "block",
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 204 });
    if (url.pathname.endsWith(".wav")) {
      return route.fulfill({ contentType: "audio/wav", body: excerpt(!url.pathname.endsWith("/original.wav")) });
    }
    if (route.request().resourceType() === "media") return route.abort();
    return route.continue();
  });
  await page.addInitScript(() => {
    // Keep repeated pixel reads on the same renderer across canvas resizes.
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      if (type === "2d" && this.matches(".audio-spectrogram-canvas")) {
        options = { ...options, willReadFrequently: true };
      }
      return getContext.call(this, type, options);
    };
    window.plotFills = 0;
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (...args) {
      if (this.canvas.matches(".audio-spectrogram-canvas")) window.plotFills++;
      return fill.apply(this, args);
    };
  });

  const canvas = page.locator(".audio-spectrogram canvas");
  const readout = page.locator(".audio-spectrogram-readout");
  const fills = () => page.evaluate(() => window.plotFills);
  const painted = before => page.waitForFunction(n => window.plotFills > n, before);
  const bitmap = () => canvas.evaluate(el => el.toDataURL());
  const afterPaint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height });
    await afterPaint();
  };

  await page.goto(origin + "/writing/lossy-compression");
  await page.locator(".audio-study").scrollIntoViewIfNeeded();
  await painted(0);
  const initial = await fills();
  const original = await bitmap();
  await resize(1280, 760);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await resize(1280, 820);
  assert.equal(await fills(), initial, "height-only resizes should reuse the plot");
  assert.ok(await bitmap() === original, "skipping a paint must preserve the bitmap");

  // Dispatch the burst in one turn so the test doesn't race the resize timer.
  const duringResize = await canvas.evaluate(el => {
    el.style.transition = "none";
    for (const width of [540, 520, 500]) {
      el.style.width = width + "px";
      window.dispatchEvent(new Event("resize"));
    }
    return window.plotFills;
  });
  assert.equal(duringResize, initial, "distant width changes should wait for the final size");
  await painted(initial);
  assert.equal(await fills(), 2 * initial, "one paint should cover the burst");
  assert.equal(await canvas.evaluate(el => el.width), 750, "the settled bitmap should use the last width at 1.5x");

  const onReveal = await canvas.evaluate(async el => {
    el.style.removeProperty("width");
    window.dispatchEvent(new Event("resize"));
    const before = window.plotFills;
    el.scrollIntoView({ behavior: "instant", block: "center" });
    await new Promise(requestAnimationFrame);
    return window.plotFills - before;
  });
  assert.equal(onReveal, initial, "scrolling back should refresh the plot by the next frame");
  assert.ok(await bitmap() === original, "returning to the original size should restore the exact bitmap");
  const nearby = await canvas.evaluate(el => {
    el.style.width = "520px";
    window.dispatchEvent(new Event("resize"));
    const visible = el.width;
    window.scrollBy({ top: el.getBoundingClientRect().top - innerHeight - 100, behavior: "instant" });
    el.style.width = "500px";
    window.dispatchEvent(new Event("resize"));
    const near = el.width;
    el.style.removeProperty("width");
    window.dispatchEvent(new Event("resize"));
    el.style.removeProperty("transition");
    window.scrollTo({ top: 0, behavior: "instant" });
    return [visible, near];
  });
  assert.deepEqual(nearby, [780, 750], "visible and nearby widths should paint synchronously");

  const beforeTheme = await fills();
  await page.keyboard.press("l");
  await painted(beforeTheme);
  const themed = await bitmap();
  assert.ok(themed !== original, "theme should update the axes");
  await canvas.evaluate(el => {
    el.style.setProperty("--spectrum-low", "#ff3311");
    window.dispatchEvent(new Event("resize"));
  });
  const recolored = await bitmap();
  assert.ok(recolored !== themed, "a palette change should invalidate the plot");
  await canvas.evaluate(el => {
    el.width = el.width;
    el.dispatchEvent(new Event("contextrestored"));
  });
  assert.ok(await bitmap() === recolored, "a restored context needs a fresh bitmap");

  const light = await fills();
  await page.locator(".writing-font-picker summary").click();
  await page.locator(".writing-body").evaluate(el => {
    window.fontTransitions = new Set();
    el.addEventListener("transitionrun", event => {
      if (/^(font-size|line-height|width|max-width|height|margin-|padding-|vertical-align|top|letter-spacing)/.test(event.propertyName)) {
        window.fontTransitions.add(event.propertyName);
      }
    });
  });
  await page.locator(".writing-font-option-mono").click();
  await painted(light);
  assert.deepEqual(await page.evaluate(() => [...window.fontTransitions]), [], "changing fonts should not animate article layout");
  const mono = await fills();
  assert.equal(mono - light, initial, "the font change should produce one final paint");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 819, deviceScaleFactor: 3, mobile: false });
  await painted(mono);
  assert.ok(await canvas.evaluate(el => el.width === el.clientWidth * 2), "DPR is capped at 2");

  const wide = await fills();
  await resize(470, 820);
  await painted(wide);
  const narrow = await fills();
  await canvas.hover();
  await readout.filter({ hasText: /-180\.0 dBFS/ }).waitFor();
  await page.locator(".audio-spectrogram svg").evaluate(svg => {
    window.cursorTransitions = [];
    svg.addEventListener("transitionrun", ({ propertyName }) => {
      if (["cx", "cy", "d"].includes(propertyName)) window.cursorTransitions.push(propertyName);
    });
  });
  await canvas.press("Home");
  await readout.filter({ hasText: /^0\.000 s/ }).waitFor();
  const marker = page.locator(".audio-spectrogram svg circle");
  const y = Number(await marker.getAttribute("cy"));
  const beforeUp = await readout.textContent();
  await canvas.press("ArrowUp");
  await afterPaint();
  assert.ok(Number(await marker.getAttribute("cy")) < y, "ArrowUp should raise the marker");
  assert.notEqual(await readout.textContent(), beforeUp, "ArrowUp should change the frequency");
  assert.deepEqual(await page.evaluate(() => window.cursorTransitions), [], "the cursor should move with the readout");
  assert.equal(await fills(), narrow, "inspecting bins should only update the overlay");
  await page.getByRole("button", { name: "64 kbps", exact: true }).click();
  await painted(narrow);
  assert.match(await canvas.getAttribute("aria-label"), /^64 kbps spectrogram/);
  await canvas.press("Home");
  await readout.filter({ hasText: /^0\.000 s/ }).waitFor();
  // A full-scale impulse at the center of a 512-sample Hann window has a non-DC level of 20 log10(2 / 255.5).
  assert.match(await readout.textContent(), /-42\.1 dBFS/);
  const axes = page.locator(".quality-chart .quality-axis-label");
  assert.deepEqual(await axes.allTextContents(), ["quality", "less compression", "more compression →"]);
  await page.getByRole("group", { name: "Choose compression type" }).getByText("MP3").click();
  assert.deepEqual(await axes.allTextContents(), ["quality", "← more compression", "less compression"]);
  console.log("PASS spectrogram resize, theme, font, DPR, pointer, keyboard and bitrate");
});
