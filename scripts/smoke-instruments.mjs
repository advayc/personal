// Run against a local production build with node scripts/smoke-instruments.mjs <origin>.
import assert from "node:assert/strict";
import { chromium } from "playwright";

async function stationary(instrument) {
  const writes = await instrument.evaluate(async el => {
    let count = 0;
    const observer = new MutationObserver(entries => { count += entries.length; });
    observer.observe(el, { subtree: true, attributes: true, childList: true, characterData: true });
    await new Promise(resolve => setTimeout(resolve, 350));
    observer.disconnect();
    return count;
  });
  assert.equal(writes, 0, "stationary instrument should not mutate the DOM");
}

async function checkPid(page) {
  const pid = page.locator(".pid-study");
  const head = pid.locator(".pid-chart-head");
  // Allow visibility and media changes to reach the effect before sampling.
  const settle = () => page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const advancing = async () => {
    const start = await head.getAttribute("cx");
    await page.waitForFunction(
      x => document.querySelector(".pid-chart-head").getAttribute("cx") !== x,
      start, { timeout: 3000 },
    );
  };
  const show = async (selector, block, expected) => {
    await page.locator(selector).evaluate((el, block) => el.scrollIntoView({ block, behavior: "instant" }), block);
    await settle();
    const visible = await pid.evaluate(el => ["study", "motor", "chart", "readout"].filter(part => {
      const node = part === "study" ? el : el.querySelector(".pid-" + part);
      const { top, bottom } = node.getBoundingClientRect();
      return bottom > 0 && top < innerHeight;
    }));
    assert.deepEqual(visible, ["study", ...expected], selector);
    if (expected.length) await advancing();
    else await stationary(pid);
  };
  const motorEdge = async gap => {
    await pid.locator(".pid-motor").evaluate((el, gap) => window.scrollBy({
      top: el.getBoundingClientRect().top - innerHeight - gap, behavior: "instant",
    }), gap);
    await settle();
  };

  await page.setViewportSize({ width: 1440, height: 900 });
  await show("#planetary", "start", []);
  await show(".pid-study", "center", ["motor", "chart", "readout"]);
  // The chart and readout leave together while the motor stays in view.
  await show(".pid-motor", "end", ["motor"]);
  // Just inside and outside the stroke allowance, independently of rotor angle.
  await motorEdge(4);
  await advancing();
  await motorEdge(12);
  await stationary(pid);
  await show("#planetary", "start", []);
  await show(".pid-readout", "start", ["readout"]);
  await page.setViewportSize({ width: 1440, height: 200 });
  await show(".pid-chart", "center", ["chart"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await settle();
  await stationary(pid);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await advancing();

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle();
  await stationary(pid);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await advancing();
}

export async function checkInstruments(browser, url) {
  const { origin, hostname } = new URL(url);
  assert.ok(["localhost", "127.0.0.1"].includes(hostname));
  const page = await browser.newPage({
    serviceWorkers: "block", extraHTTPHeaders: { DNT: "1" }, reducedMotion: "no-preference",
  });
  await page.route("**/*", route => {
    const target = new URL(route.request().url());
    if (target.origin !== origin) return route.abort();
    if (target.pathname.startsWith("/api/")) return route.fulfill({ status: 204 });
    return route.continue();
  });
  await page.goto(origin + "/systems#chronograph");
  const watch = page.locator(".watch-study");
  const gear = page.locator(".gearbox-study");
  const click = (el, name) => el.getByRole("button", { name, exact: true }).click();
  const angle = async selector => {
    const transform = await page.locator(selector).getAttribute("transform");
    return Number(transform.match(/^rotate\((.+)\)$/)[1]);
  };
  const seconds = '[data-watch-gear="seconds"]';
  const hand = "[data-watch-second]";

  const checkStopwatch = async () => {
    await click(watch, "start stopwatch");
    // Wait for a real tick without assuming a frame rate or a particular balance angle.
    await watch.locator("output").filter({ hasNotText: "00:00.0" }).waitFor();
    const delayed = await watch.locator("svg").evaluate(svg =>
      svg.getAnimations({ subtree: true })
        .filter(a => a.transitionProperty === "transform" || a.transitionProperty === "d")
        .filter(a => !a.effect.target.matches("[data-watch-column], .mechanism-zoom"))
        .map(a => a.effect.target.getAttributeNames().find(name => name.startsWith("data-watch-"))),
    );
    assert.deepEqual(delayed, [], "CSS should not interpolate the watch's per-frame geometry");
  };

  await click(watch, "dial");
  await click(watch, "run movement");
  await stationary(watch);
  await click(watch, "pause movement");
  await click(watch, "movement");
  const phase = await angle(seconds);
  assert.ok(phase > 0, "movement must advance behind the stationary dial");
  await click(watch, "+1 second");
  assert.ok(Math.abs(await angle(seconds) - phase - 6) < 1e-8);
  await click(watch, "dial");
  assert.equal(await angle(hand), 0);
  await checkStopwatch();
  await click(watch, "pause movement");
  const elapsed = await angle(hand);
  assert.ok(elapsed > 0);
  await stationary(watch);
  await click(watch, "+1 second");
  assert.ok(Math.abs(await angle(hand) - elapsed - 6) < 1e-8);
  await click(watch, "run movement");
  await click(watch, "stop stopwatch");
  await watch.locator("select").selectOption("8");
  await click(watch, "closer look");
  assert.match(await watch.locator("output").textContent(), /8× time · clutch disengaged/);
  await stationary(watch);
  await click(watch, "reset stopwatch");
  assert.equal(await angle(hand), 0);
  await click(watch, "pause movement");
  await click(watch, "movement");
  await checkStopwatch();
  await click(watch, "pause movement");

  await page.locator("#planetary").scrollIntoViewIfNeeded();
  const rpm = gear.locator("input");
  const zero = () => rpm.evaluate(el => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "0");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await zero();
  await click(gear, "run");
  await stationary(gear);
  await click(gear, "turn input");
  assert.equal(await angle("[data-sun]"), 30);
  for (const [key, direction] of [["Home", -1], ["End", 1]]) {
    const before = await angle("[data-sun]");
    await rpm.press(key);
    await page.waitForFunction(([start, sign]) => {
      const sun = document.querySelector("[data-sun]").getAttribute("transform");
      return (Number(sun.slice(7, -1)) - start) * sign > 0;
    }, [before, direction]);
    await zero();
    await stationary(gear);
  }
  await click(gear, "pause");
  await rpm.press("End");
  await stationary(gear);
  await checkPid(page);
  await page.close();
}

if (import.meta.main) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    await checkInstruments(browser, process.argv[2]);
  } finally {
    await browser.close();
  }
}
