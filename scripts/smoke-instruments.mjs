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

export async function checkInstruments(browser, url) {
  const { origin, hostname } = new URL(url);
  assert.ok(["localhost", "127.0.0.1"].includes(hostname));
  const page = await browser.newPage({ serviceWorkers: "block" });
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
