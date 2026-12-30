// Run against a local production build with node scripts/smoke-nums.mjs <origin>.
import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function checkNums(browser, url) {
  const { origin, hostname } = new URL(url);
  assert.ok(["localhost", "127.0.0.1"].includes(hostname));
  const page = await browser.newPage({ serviceWorkers: "block", extraHTTPHeaders: { DNT: "1" } });
  await page.route("**/*", route => {
    const request = route.request();
    const target = new URL(request.url());
    if (target.origin !== origin || request.resourceType() === "media" || /\.(mp4|webm)$/.test(target.pathname)) return route.abort();
    if (/^\/(api|_vercel)\//.test(target.pathname)) return route.fulfill({ status: 204 });
    return route.continue();
  });
  await page.goto(origin + "/projects/nums");
  await page.locator("html[data-background]").waitFor();
  const start = Date.now();
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);

  const hit = page.locator(".nums-action");
  const example = name => page.getByRole("button", { name, exact: true });
  const count = () => page.locator(".nums-counter-panel strong")
    .evaluate(el => Number(el.textContent.replace(/\D/g, "")));
  const expectStep = async (step, elapsed = 0) => {
    if (elapsed) await page.clock.runFor(elapsed);
    await page.locator(`.nums-diagram[data-step="${step}"]`).waitFor({ timeout: 1500 });
  };
  const finishHit = async () => {
    await expectStep(0);
    await expectStep(0, 419);
    await expectStep(1, 1);
    await expectStep(1, 519);
    await expectStep(2, 1);
    await expectStep(2, 859);
    await expectStep(-1, 1);
  };

  const sample = async () => JSON.parse(await page.locator(".nums-code-panel pre").last().textContent());
  const views = await count();
  assert.deepEqual(await sample(), { id: "portfolio-home", hits: views, source: "redis" });
  await page.locator("#nums-counter-id").fill("custom-id");
  await example("page views").press("Enter");
  await hit.press("Enter");
  await finishHit();
  assert.deepEqual(await sample(), { id: "custom-id", hits: views + 1, source: "redis" });
  for (let i = 0; i < 7; i++) {
    if (i) await page.clock.runFor(135);
    await hit.press("Space");
  }
  assert.equal(await count(), views + 8);
  await finishHit();

  await example("downloads").press("Enter");
  const downloads = await count();
  assert.deepEqual(await sample(), { id: "demo-download", hits: downloads, source: "redis" });
  await hit.press("Space");
  await example("page views").press("Space");
  await expectStep(-1);
  await expectStep(-1, 420);
  await expectStep(-1, 520);
  await expectStep(-1, 860);
  assert.equal(await count(), views + 8);
  await example("downloads").press("Enter");
  assert.equal(await count(), downloads + 1);
  await page.close();
}

if (import.meta.main) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    await checkNums(browser, process.argv[2]);
  } finally {
    await browser.close();
  }
}
