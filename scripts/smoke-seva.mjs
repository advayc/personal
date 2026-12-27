// Run against a local production build with node scripts/smoke-seva.mjs <origin>.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 736 }, extraHTTPHeaders: { DNT: "1" }, serviceWorkers: "block",
  });
  page.setDefaultTimeout(5000);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().resourceType() === "media") return route.abort();
    const local = url.pathname === "/projects/seva-eats" || url.pathname === "/projects/seva-eats/route-map.webp"
      || url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/_next/data/");
    return local ? route.continue() : route.abort();
  });
  await page.clock.install({ time: 0 });
  await page.goto(origin + "/projects/seva-eats");
  const planner = page.locator("#route-planner");
  const button = name => planner.getByRole("button", { name, exact: true });
  const map = planner.getByRole("img", { name: /Two volunteer routes/ });
  const cars = map.locator('g[transform*="rotate("]');
  const positions = () => cars.evaluateAll(nodes => nodes.map(node => node.getAttribute("transform")));
  // Wait for a native intersection sample before advancing the playback clock.
  const inView = () => map.evaluate(el => new Promise(resolve => {
    const observer = new IntersectionObserver(([entry]) => {
      observer.disconnect();
      resolve(entry.isIntersecting);
    });
    observer.observe(el);
  }));
  const playOffscreen = async name => {
    await button(name).click();
    await button("Pause drivers").waitFor();
    assert.equal(await inView(), false);
  };
  await button("Best assignment").click();
  await button("Play both routes").evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.clock.pauseAt(60_000);
  await playOffscreen("Play both routes");
  const initial = await positions();
  assert.equal(initial.length, 2);
  await page.clock.runFor(2080);
  assert.deepEqual(await positions(), initial, "offscreen cars should not move in the DOM");

  await button("Pause drivers").click();
  const paused = await positions();
  assert.notDeepEqual(paused, initial, "pause should capture elapsed driving time");
  await page.clock.runFor(9000);
  assert.deepEqual(await positions(), paused);
  await playOffscreen("Resume drivers");
  await page.clock.runFor(6600);
  await button("Pause drivers").waitFor();
  await page.clock.runFor(200);
  await button("Replay drivers").waitFor();
  assert.notDeepEqual(await positions(), paused, "both routes finish while only the controls are visible");

  await playOffscreen("Replay drivers");
  await page.clock.runFor(2000);
  await map.scrollIntoViewIfNeeded();
  assert.ok(await inView());
  const returned = await positions();
  assert.notDeepEqual(returned, initial);
  assert.ok(await cars.evaluateAll(nodes => nodes.every(node =>
    node.getAnimations().every(animation => animation.transitionProperty !== "transform" || animation.playState === "finished")
  )), "re-entry should not animate from stale positions");
  await page.clock.runFor(80);
  assert.notDeepEqual(await positions(), returned, "visible cars should keep moving after re-entry");
  console.log("PASS Seva offscreen playback, pause, finish and re-entry");
} finally {
  await browser.close();
}
