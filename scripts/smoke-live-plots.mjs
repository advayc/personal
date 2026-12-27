// Run against a local production build with node scripts/smoke-live-plots.mjs <origin>.
import assert from "node:assert/strict";
import { chromium } from "playwright";

async function checkSample(chart) {
  const { lag, transitions } = await chart.evaluate(svg => {
    const errors = Array.from(svg.querySelectorAll("circle"), dot => {
      const style = getComputedStyle(dot);
      return Math.hypot(
        parseFloat(style.cx) - Number(dot.getAttribute("cx")),
        parseFloat(style.cy) - Number(dot.getAttribute("cy")),
      );
    });
    const transitions = svg.getAnimations({ subtree: true })
      .map(animation => animation.transitionProperty)
      .filter(property => ["cx", "cy", "d"].includes(property));
    return { lag: Math.max(...errors), transitions };
  });
  assert.deepEqual(transitions, [], "plot geometry should follow the simulation without CSS interpolation");
  assert.ok(Number.isFinite(lag) && lag < 0.01, `plot marker differs from its sample by ${lag} SVG units`);
}

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const page = await browser.newPage({
    extraHTTPHeaders: { DNT: "1" }, serviceWorkers: "block", reducedMotion: "no-preference",
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 204 });
    return route.continue();
  });
  await page.goto(origin + "/systems");
  for (const [id, slider] of [["kalman", "Kalman sensor noise"], ["pid", "PID target position"]]) {
    const study = page.locator("#" + id);
    const chart = study.locator("." + id + "-chart");
    const click = name => study.getByRole("button", { name, exact: true }).click();
    const nextSample = async () => {
      const marker = "." + id + "-chart circle";
      const previous = await page.locator(marker).first().getAttribute("cy");
      await page.waitForFunction(([selector, y]) =>
        document.querySelector(selector).getAttribute("cy") !== y, [marker, previous]);
      await checkSample(chart);
    };
    await study.scrollIntoViewIfNeeded();
    await chart.scrollIntoViewIfNeeded();
    await nextSample();
    await click("pause");
    await study.getByRole("slider", { name: slider }).press("End");
    await checkSample(chart);
    await click("restart");
    await checkSample(chart);
    await click("run");
    await nextSample();
  }
  console.log("PASS live Kalman and PID plot geometry, slider updates, restart and resume");
} finally {
  await browser.close();
}
