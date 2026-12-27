// Run against a local production build with node scripts/smoke-theme.mjs <origin>.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const page = await browser.newPage({ extraHTTPHeaders: { DNT: "1" }, serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const asset = /^\/_next\/(?:data|static)\/.*\.(?:js|css|json)$/.test(url.pathname);
    return url.origin === origin && (url.pathname === "/" || asset) ? route.continue() : route.abort();
  });
  await page.goto(origin);
  await page.waitForFunction(() => localStorage.getItem("portfolioBackground") === "gray");
  await page.keyboard.press("Control+k");
  const dialog = page.locator(".command-dialog[open]");
  await dialog.waitFor();

  // Check the cascade after a live preference change without racing a transition timer.
  for (const reducedMotion of ["no-preference", "reduce", "no-preference"]) {
    await page.emulateMedia({ reducedMotion });
    if (reducedMotion === "reduce") {
      await dialog.getByRole("slider").press("End");
      await page.locator('html[data-background="white"]').waitFor();
    }
    for (const selector of ["body", ".portfolio", ".command-dialog", ".command-dialog .theme-slider-thumb"]) {
      const transitions = await page.locator(selector).evaluate(element => {
        const style = getComputedStyle(element);
        return style.transitionProperty !== "none" && style.transitionDuration.split(",").some(t => parseFloat(t) > 0);
      });
      assert.equal(transitions, reducedMotion === "no-preference", `${selector} with ${reducedMotion}`);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
