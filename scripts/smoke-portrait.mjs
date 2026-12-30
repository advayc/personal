// Run against a local production build with Playwright.
import assert from "node:assert/strict";
import { runBrowserSmoke } from "./browser-smoke.mjs";

await runBrowserSmoke(async (browser, origin) => {
  for (const [width, deviceScaleFactor] of [[1440, 2], [390, 1.1], [390, 1.25]]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 }, deviceScaleFactor,
      extraHTTPHeaders: { DNT: "1" }, serviceWorkers: "block",
    });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || url.pathname.startsWith("/api/") || route.request().resourceType() === "media") return route.abort();
      return route.continue();
    });
    await page.addInitScript(() => {
      window.portraitRasters = 0;
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
        if (source.matches?.(".portrait img")) window.portraitRasters++;
        draw.call(this, source, ...args);
        if (source.matches?.(".portrait-photo")) {
          window.sourcePhoto = this.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
        }
      };
    });
    await page.goto(origin);
    const portrait = page.locator("button.portrait");
    await page.locator(".portrait.is-dither").waitFor();
    const rasters = () => page.evaluate(() => window.portraitRasters);
    await portrait.locator(".portrait-photo").dispatchEvent("load");
    assert.equal(await rasters(), 2, "initial observation and duplicate loads should reuse the image pair");
    if (deviceScaleFactor === 2) {
      // Keep the selected sources fixed so only the breakpoint changes the raster.
      await portrait.locator("img").evaluateAll(images => images.forEach(img => { img.sizes = "136px"; }));
      for (const [viewport, w, h] of [[430, 176, 234], [width, 272, 362]]) {
        const before = await rasters();
        await page.setViewportSize({ width: viewport, height: 820 });
        await page.waitForFunction(([w, h]) => {
          const canvas = document.querySelector(".portrait-dither");
          return canvas.width === w && canvas.height === h;
        }, [w, h]);
        assert.equal(await rasters() - before, 2, "rasterize just the final size once per image");
      }
    }
    await page.evaluate(() => {
      const canvas = document.querySelector(".portrait-dither");
      const ctx = canvas.getContext("2d");
      const put = ctx.putImageData.bind(ctx);
      const pixels = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const buffers = new Set();
      let uploads = 0;
      let partial = 0;
      ctx.putImageData = (image, ...args) => {
        put(image, ...args);
        buffers.add(image);
        uploads++;
        if (args.length === 6 && args[5] < canvas.height) partial++;
      };
      window.portraitStats = () => {
        const data = pixels();
        return {
          buffers: buffers.size, uploads, partial,
          original: window.sourcePhoto.length === data.length && window.sourcePhoto.every((v, i) =>
            window.sourcePhoto[i - i % 4 + 3] <= 16 || v === data[i]),
          tinted: data.some((v, i) => i % 4 === 0 && v === 17 && data[i + 1] === 85 && data[i + 2] === 187),
        };
      };
    });
    const stats = () => page.evaluate(() => window.portraitStats());
    const { x, y, width: w, height: h } = await portrait.boundingBox();
    const enter = () => page.mouse.move(x + w / 2, y + h / 2);
    const leave = () => page.mouse.move(1, 1);
    const start = Date.now();
    await page.clock.install({ time: start });
    await page.clock.pauseAt(start + 1000);
    await enter();
    assert.ok((await stats()).original, `photo pixels at ${deviceScaleFactor}×`);
    await page.clock.runFor(112);
    await portrait.evaluate(button => button.style.setProperty("--accent", "#1155bb"));
    await page.clock.runFor(16);
    assert.ok((await stats()).tinted);
    await leave();
    await page.clock.runFor(32);
    await enter();
    await page.clock.runFor(700);
    assert.ok(await portrait.evaluate(button => button.classList.contains("is-ascii")));
    await leave();
    await page.clock.runFor(300);
    const result = await stats();
    assert.equal(result.buffers, 1);
    assert.ok(result.uploads > 1 && result.original);
    assert.ok(result.partial > 0);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".portrait.is-dither").waitFor({ state: "detached" });
    await enter();
    await page.clock.runFor(700);
    assert.equal((await stats()).uploads, result.uploads);
    console.log({ width, deviceScaleFactor, ...result });
    await page.close();
  }
});
