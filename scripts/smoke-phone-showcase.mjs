// Run against a local production build with node scripts/smoke-phone-showcase.mjs <origin>.
import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function checkPhoneShowcase(browser, url) {
  const { origin, hostname } = new URL(url);
  assert.ok(["localhost", "127.0.0.1"].includes(hostname));
  const page = await browser.newPage({
    viewport: { width: 1366, height: 650 }, extraHTTPHeaders: { DNT: "1" }, serviceWorkers: "block",
  });
  try {
    await page.route("**/*", route => {
      const request = route.request();
      const target = new URL(request.url());
      if (target.origin !== origin || /^\/(api|_vercel)\//.test(target.pathname) ||
          request.resourceType() === "media" || /\.(mp4|webm)$/.test(target.pathname)) return route.abort();
      return route.continue();
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
      HTMLMediaElement.prototype.play = async () => {};
    });
    const button = name => page.getByRole("button", { name, exact: true });
    const controls = page.locator('[aria-label="App walkthrough"]');
    const current = page.locator('img[data-current="true"]');
    const step = title => button("Show " + title).and(page.locator('[aria-current="step"]')).waitFor({ timeout: 3000 });
    const requests = [];
    page.on("request", request => {
      if (request.url().startsWith(origin + "/projects/spy/")) requests.push(request.url());
    });
    const stationary = async () => {
      const screen = await current.getAttribute("src");
      const count = requests.length;
      await page.waitForTimeout(1200); // Longer than one 900 ms replay step.
      assert.equal(await current.getAttribute("src"), screen);
      assert.deepEqual(requests.slice(count), []);
    };
    const leave = async () => {
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
      assert.ok(await controls.evaluate(el => el.parentElement.getBoundingClientRect().bottom < 0));
    };
    const hidden = value => page.evaluate(value => {
      // Deliver visibility changes without relying on background timer throttling.
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);

    await page.goto(origin + "/projects/spy");
    await button("Replay all screens").click();
    await button("Pause").waitFor();
    await leave();
    await stationary();
    await controls.scrollIntoViewIfNeeded();
    await step("Add your players");
    await hidden(true);
    await stationary();
    await hidden(false);
    assert.equal(await current.getAttribute("alt"), "Add your players");
    await step("Choose the topic");
    await button("Pause").press("Space");
    await leave();
    await page.waitForTimeout(100);
    await controls.scrollIntoViewIfNeeded();
    await stationary();

    // The controls on their own must still show replay progress.
    await page.setViewportSize({ width: 390, height: 650 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin + "/projects/seva-eats");
    await controls.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
    assert.ok(await current.evaluate(img => img.closest("figure").getBoundingClientRect().bottom < 0));
    await button("Replay all screens").press("Enter");
    await step("Learn about the service");
    await button("Pause").click();
    assert.equal(await current.getAttribute("alt"), "Learn about the service");
  } finally {
    await page.close();
  }
}

if (import.meta.main) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    await checkPhoneShowcase(browser, process.argv[2]);
    console.log("PASS phone replay visibility, image requests, manual pause and mobile controls");
  } finally {
    await browser.close();
  }
}
