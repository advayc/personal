// Run against a local production build with Playwright.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  // The narrower portrait at 1.25× has fractional (3.75 px) cell boundaries.
  for (const [width, deviceScaleFactor] of [[1440, 2], [390, 1.25]]) {
    const page = await browser.newPage({ viewport: { width, height: 820 }, deviceScaleFactor });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || url.pathname.startsWith("/api/")) return route.abort();
      return route.continue();
    });
    await page.goto(origin);
    const portrait = page.locator("button.portrait");
    await page.locator(".portrait.is-dither").waitFor();
    await page.evaluate(() => {
      const canvas = document.querySelector(".portrait-dither");
      const ctx = canvas.getContext("2d");
      const put = ctx.putImageData.bind(ctx);
      const pixels = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const buffers = new Set();
      let first;
      let uploads = 0;
      let partial = 0;
      ctx.putImageData = (image, ...args) => {
        put(image, ...args);
        buffers.add(image);
        uploads++;
        if (args.length === 6 && args[5] < canvas.height) partial++;
        first ??= pixels();
      };
      window.portraitStats = () => {
        const data = pixels();
        return {
          buffers: buffers.size, uploads, partial,
          original: first?.every((v, i) => v === data[i]),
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
    assert.equal(result.partial > 0, deviceScaleFactor === 2);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".portrait.is-dither").waitFor({ state: "detached" });
    await enter();
    await page.clock.runFor(700);
    assert.equal((await stats()).uploads, result.uploads);
    console.log({ width, deviceScaleFactor, ...result });
    await page.close();
  }
} finally {
  await browser.close();
}
