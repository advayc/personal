// Run against a local production build with node scripts/smoke-live-plots.mjs <origin>.
import assert from "node:assert/strict";
import { mockSystemRequests, runBrowserSmoke } from "./browser-smoke.mjs";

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

await runBrowserSmoke(async (browser, origin) => {
  const page = await browser.newPage({
    extraHTTPHeaders: { DNT: "1" }, serviceWorkers: "block", reducedMotion: "no-preference",
  });
  await mockSystemRequests(page, origin);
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
    const line = chart.locator(id === "kalman" ? ".kalman-estimate-line" : ".pid-target-line");
    const before = await line.getAttribute("d");
    const control = study.getByRole("slider", { name: slider });
    await control.press("End");
    assert.equal(await control.inputValue(), await control.getAttribute("max"));
    assert.notEqual(await line.getAttribute("d"), before, slider + " should update the paused plot");
    await checkSample(chart);
    await click("restart");
    if (id === "kalman") assert.match(await study.locator(".kalman-readout").textContent(), /frame 1\s*$/);
    else assert.equal(await chart.locator(".pid-chart-head").getAttribute("cx"), "48");
    await checkSample(chart);
    await click("run");
    await nextSample();
  }
  console.log("PASS live Kalman and PID plot geometry, slider updates, restart and resume");
});
