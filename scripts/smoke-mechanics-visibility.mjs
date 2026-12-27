// Run against a local production build with node scripts/smoke-mechanics-visibility.mjs <origin>.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 736 },
    reducedMotion: "no-preference",
    extraHTTPHeaders: { DNT: "1" },
    serviceWorkers: "block",
  });
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin || url.pathname.startsWith("/api/") || request.resourceType() === "media")
      return route.abort();
    return route.continue();
  });
  await page.goto(origin + "/systems#chronograph");
  for (const [id, run] of [["chronograph", "run movement"], ["planetary", "run"]]) {
    const section = page.locator("#" + id);
    await section.scrollIntoViewIfNeeded();
    const instrument = section.locator(".system-instrument");
    await instrument.getByRole("button", { name: run, exact: true }).click();
    for (const edge of ["top", "bottom"]) {
      for (const inset of [-40, 4]) {
        const { overlap, writes } = await instrument.evaluate(async (el, { edge, inset }) => {
          // The controls count as part of the instrument, even when the SVG is offscreen.
          const rect = el.getBoundingClientRect();
          const top = edge === "top" ? rect.bottom - inset : rect.top - innerHeight + inset;
          window.scrollBy({ top, behavior: "instant" });
          const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
          // Allow the intersection notification and the initial zero-delta frame to settle.
          for (let i = 0; i < 4; i++) await frame();
          let writes = 0;
          const observer = new MutationObserver(records => { writes += records.length; });
          observer.observe(el.querySelector("svg"), { subtree: true, attributes: true });
          for (let i = 0; i < 8; i++) await frame();
          observer.disconnect();
          const { top: y, bottom } = el.getBoundingClientRect();
          return { overlap: Math.min(bottom, innerHeight - y), writes };
        }, { edge, inset });
        const label = `${id} at ${edge} edge (${inset}px in view)`;
        assert.ok(Math.abs(overlap - inset) < 1, `${label} actually at ${overlap}px`);
        assert.equal(writes > 0, inset > 0, `${label} produced ${writes} SVG writes`);
      }
    }
  }
  console.log("PASS watch and gearbox pause outside either edge and resume on partial visibility");
} finally {
  await browser.close();
}
