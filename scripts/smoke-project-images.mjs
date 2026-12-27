// Run against a local production build with its project assets present.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  for (const [slug, section, file, width, dpr, candidateWidth] of [
    ["gq-planets", ".gq-slide-figure", "gq-slides/1.webp", 390, 2, 750],
    ["gq-planets", ".gq-slide-figure", "gq-slides/1.webp", 1050, 2, 1800],
    ["gq-atlas", '[aria-label="GQ Atlas screenshots"]', "gq-atlas/globe.webp", 390, 3, 1080],
    ["gq-atlas", '[aria-label="GQ Atlas screenshots"]', "gq-atlas/globe.webp", 1366, 2, 1920],
    ["gq-atlas", "#presentation", "gq-atlas/slide-1.webp", 390, 2, 750],
    ["gq-atlas", "#presentation", "gq-atlas/slide-1.webp", 1050, 2, 1440],
    ["ib-psychology", "[aria-labelledby=session-heading]", "ib-psychology/start-instructor.webp", 390, 1, 384],
    ["ib-psychology", "[aria-labelledby=session-heading]", "ib-psychology/start-instructor.webp", 390, 3, 896],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 840 }, deviceScaleFactor: dpr, reducedMotion: "reduce" });
    await page.route(url => url.origin !== origin || url.pathname.startsWith("/api/"), route =>
      new URL(route.request().url()).origin === origin ? route.fulfill({ status: 204 }) : route.abort());
    const original = `/projects/${file}`;
    const responses = [];
    page.on("response", response => {
      if (response.url() === origin + original) responses.push(response);
    });
    await page.goto(`${origin}/projects/${slug}`);
    const opener = page.locator(`${section} .project-image-zoom`).first();
    const preview = opener.locator("img");
    await preview.scrollIntoViewIfNeeded();
    await preview.evaluate(img => img.decode());
    assert.equal(await preview.getAttribute("loading"), "lazy");
    assert.equal(await preview.getAttribute("src"), original);
    const widthAttr = Number(await preview.getAttribute("width"));
    const candidates = (await preview.getAttribute("srcset")).split(", ");
    assert.equal(candidates.at(-1), `${original} ${widthAttr}w`);
    const current = await preview.evaluate(img => img.currentSrc);
    assert.ok(candidates.includes(`${current.slice(origin.length)} ${candidateWidth}w`));
    assert.equal(responses.length, candidateWidth === widthAttr ? 1 : 0);

    await opener.press("Enter");
    const full = page.locator("dialog.image-lightbox[open] img");
    await full.evaluate(img => img.decode());
    assert.equal(await full.evaluate(img => img.currentSrc), origin + original);
    assert.equal(await full.evaluate(img => img.naturalWidth), widthAttr);
    assert.match(responses[0].headers()["cache-control"], /\bmax-age=60\b/);
    await page.keyboard.press("Escape");
    await full.waitFor({ state: "detached" });
    assert.ok(await opener.evaluate(button => document.activeElement === button));
    await page.close();
  }
  console.log("PASS responsive project images, original fallback, caching and lightbox");
} finally {
  await browser.close();
}
