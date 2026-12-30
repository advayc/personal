// Run against a local production build. All proxy and visit requests stay in this test.
import assert from "node:assert/strict";
import { runBrowserSmoke } from "./browser-smoke.mjs";

await runBrowserSmoke(async (browser, origin) => {
  const page = await browser.newPage({
    viewport: { width: 1500, height: 960 }, reducedMotion: "reduce", extraHTTPHeaders: { DNT: "1" },
  });
  const errors = [];
  const loads = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.text().includes("same key")) errors.push(msg.text()); });
  function mockRequests(route) {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/proxy") {
      loads.push(url.searchParams.get("url"));
      return route.fulfill({ contentType: "text/html", body: "<script>parent.postMessage({type:'title',title:'Test page'},'*')</script>" });
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 204 });
    return route.continue();
  }
  await page.route("**/*", mockRequests);
  const button = name => page.getByRole("button", { name, exact: true });
  const file = id => page.locator(`[data-file-id="${id}"] button`);
  const windows = page.locator(".terminal-container");
  const overlay = page.locator(".selection-box");

  async function assertWindowTransitions() {
    const properties = await windows.evaluate(el => getComputedStyle(el).transitionProperty);
    assert.doesNotMatch(properties, /\b(all|transform|opacity)\b/, "Framer Motion controls opening and dragging");
    assert.match(properties, /\bwidth\b/, "Maximize and restore should still transition width");
  }

  await page.goto(origin + "/archive?tx=22&ty=24");
  await button("Close site versions").click();
  await page.mouse.move(80, 120);
  await page.mouse.down();
  await page.mouse.move(35, 60);
  assert.deepEqual(await overlay.boundingBox(), { x: 35, y: 60, width: 45, height: 60 });
  await page.mouse.up();
  assert.equal(await overlay.isVisible(), false);

  await file("experience").dblclick();
  await windows.first().waitFor();
  assert.equal(await windows.count(), 1);
  await assertWindowTransitions();
  await file("experience").click();
  await windows.nth(1).waitFor();
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await windows.nth(1).locator(".cursor").waitFor({ state: "detached" });
  assert.equal(await windows.first().locator(".cursor").count(), 1);
  await page.keyboard.press("Escape");
  await windows.nth(1).waitFor({ state: "detached" });
  assert.equal(await windows.count(), 1);
  await file("projects").click();
  await windows.nth(1).locator("article").first().waitFor();
  assert.equal(await windows.nth(1).locator("article").count(), 8);
  await windows.first().getByRole("button", { name: "Close" }).dispatchEvent("click");
  await file("experience").dispatchEvent("click");
  await windows.nth(1).waitFor();
  await windows.nth(1).getByRole("button", { name: "Close" }).click();
  await button("Close").click();

  await file("draw").click();
  await assertWindowTransitions();
  const canvas = page.locator("[data-draw-instance] canvas");
  const bitmap = () => canvas.evaluate(el => el.toDataURL());
  const blank = await bitmap();
  await canvas.click({ position: { x: 60, y: 70 } });
  const dot = await bitmap();
  assert.notEqual(dot, blank);
  await button("undo").click();
  assert.equal(await bitmap(), blank);
  await button("redo").click();
  assert.equal(await bitmap(), dot);
  await button("Maximize").click();
  assert.equal(await bitmap(), dot);
  await button("clear").click();
  assert.equal(await bitmap(), blank);
  await button("undo").click();
  await button("fill").click();
  await canvas.click({ position: { x: 10, y: 10 } });
  const filled = await bitmap();
  assert.notEqual(filled, dot);
  await button("redo").click();
  assert.equal(await bitmap(), filled);
  await button("undo").click();
  assert.equal(await bitmap(), dot);
  await button("redo").click();
  assert.equal(await bitmap(), filled);
  await button("Draw").click();
  await button("text").click();
  await canvas.dblclick({ position: { x: 150, y: 80 } });
  await page.getByLabel("Drawing text entry").press("Escape");
  await canvas.waitFor();

  // Round-trip a full stack of overlapping strokes, a text entry and a clear.
  await canvas.dblclick({ position: { x: 95, y: 55 } });
  await page.getByLabel("Drawing text entry").fill("Archive");
  await page.getByLabel("Drawing text entry").press("Enter");
  const frames = [filled, await bitmap()];
  assert.notEqual(frames[1], filled);
  await button("clear").click();
  frames.push(await bitmap());
  await button("highlight").click();
  const rect = await canvas.boundingBox();
  const move = (x, y) => page.mouse.move(rect.x + x, rect.y + y);
  for (let i = 0; i < 23; i++) {
    if (i === 14) await button("eraser").click();
    const x = 25 + (i < 14 ? i : 27 - i) * 3;
    await move(x, 40);
    await page.mouse.down();
    await move(x + 30, 65);
    await page.mouse.up();
    frames.push(await bitmap());
  }
  await canvas.evaluate(el => {
    const ctx = el.getContext("2d");
    const read = ctx.getImageData.bind(ctx);
    el.readPixels = 0;
    ctx.getImageData = (x, y, width, height) => {
      el.readPixels += width * height;
      return read(x, y, width, height);
    };
  });
  for (const redo of [false, true]) {
    for (let i = 1; i <= 26; i++) {
      await page.keyboard.press(redo ? "Control+Shift+z" : "Control+z");
      const step = Math.min(i, 25);
      assert.ok(await bitmap() === frames[redo ? step : 25 - step], `${redo ? "redo" : "undo"} ${i}`);
    }
  }
  const framesRead = await canvas.evaluate(el => {
    delete el.getContext("2d").getImageData;
    return el.readPixels / (el.width * el.height);
  });
  assert.ok(framesRead >= 4 && framesRead < 5, "Only text and clear should read full frames on undo and redo");

  // A held pointer can keep drawing outside the previous stroke's bounds after undo.
  await button("brush").click();
  await canvas.click({ position: { x: 40, y: 40 } });
  await move(320, 180);
  await page.mouse.down();
  await page.keyboard.press("Control+z");
  await move(365, 200);
  await page.mouse.up();
  const continued = await bitmap();
  await button("undo").click();
  assert.equal(await bitmap(), frames.at(-1));
  await button("redo").click();
  assert.equal(await bitmap(), continued);
  await button("Close").click();

  await page.evaluate(() => localStorage.setItem("ie-tabs", JSON.stringify([
    { id: "saved", title: "Saved", url: "https://example.org", isActive: true },
  ])));
  await file("internet").click();
  const address = page.getByPlaceholder("Search or enter URL");
  await windows.getByText("Test page").first().waitFor();
  assert.equal(await address.inputValue(), "example.org");
  await address.fill("example.org/page");
  async function navigate(action, url) {
    const done = page.waitForResponse(response => {
      const target = new URL(response.url());
      return target.pathname === "/api/proxy" && target.searchParams.get("url") === url;
    });
    await action();
    await done;
    await windows.getByText("Done", { exact: true }).waitFor();
  }
  await navigate(() => address.press("Enter"), "https://example.org/page");
  await navigate(() => button("Back").click(), "https://example.org");
  await navigate(() => button("Forward").click(), "https://example.org/page");
  await navigate(() => button("Open new tab").click(), "https://www.bing.com");
  assert.equal(await button("Back").isDisabled(), true);
  await navigate(() => button("Close tab").last().click(), "https://example.org/page");
  assert.equal(await address.inputValue(), "example.org/page");
  assert.deepEqual(loads, [
    "https://example.org", "https://example.org/page",
    "https://example.org", "https://example.org/page",
    "https://www.bing.com", "https://example.org/page",
  ]);
  await button("Close").click();
  await windows.waitFor({ state: "detached" });
  await button("Choose accent color").click();
  const color = page.getByTitle("Hex color value");
  await color.fill("#9463BF");
  await color.fill("#9");
  await color.blur();
  assert.equal(await color.inputValue(), "#9463BF");
  assert.equal(await page.evaluate(() => localStorage.getItem("siteAccentColor")), "#9463BF");

  await page.goto(origin + "/versions/2");
  await button("Close site versions").click();
  const resume = await page.getByRole("link", { name: "Open resume PDF" }).getAttribute("href");
  assert.equal(resume, "/advay_resume.pdf");
  const pdf = await page.request.head(origin + resume);
  assert.equal(pdf.status(), 200);
  assert.match(pdf.headers()["content-type"], /^application\/pdf/);
  for (const name of ["what im doing", "things ive done", "things ive built"]) {
    const region = page.getByRole("region", { name, exact: true });
    assert.equal(await region.getByRole("heading", { name, exact: true }).count(), 1);
  }
  const scan = page.locator(".mountain-scan");
  assert.equal(await scan.evaluate(el => el.getAnimations().length), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const sweep = await scan.evaluate(el => el.getAnimations()[0].effect.getKeyframes());
  assert.ok(sweep.every(frame => frame.transform && !("left" in frame)), "Mountain scan should animate via transform");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const accent = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--accent-color"));
  assert.equal(await accent(), "#9463BF");
  await button("Change accent color").click();
  await page.getByLabel("Custom accent hex color").fill("135790");
  await button("Change accent color").click();
  await page.reload();
  await button("Close site versions").click();
  assert.equal(await accent(), "#135790");
  await page.keyboard.press("Control+k");
  await page.getByText("Settings", { exact: true }).click();
  await button("Reset appearance").click();
  assert.equal(await accent(), "#ff3908");
  assert.equal(await page.evaluate(() => localStorage.getItem("siteAccentColor")), "#9463BF");

  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new DOMException("Storage blocked", "SecurityError"); },
  }));
  await page.reload();
  await button("Close site versions").click();
  await button("Change accent color").click();
  await page.getByLabel("Custom accent hex color").fill("ABCDEF");
  assert.equal(await accent(), "#ABCDEF");

  const phone = await browser.newPage({
    extraHTTPHeaders: { DNT: "1" },
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  phone.on("pageerror", error => errors.push(error.message));
  await phone.route("**/*", mockRequests);
  await phone.goto(origin + "/versions/1");
  await phone.getByLabel("Close site versions").tap();
  await phone.locator("[data-file-id=draw] button").tap();
  const touchCanvas = phone.locator("[data-draw-instance] canvas");
  await touchCanvas.tap({ position: { x: 45, y: 35 } });
  assert.ok(await touchCanvas.evaluate(el =>
    el.getContext("2d").getImageData(0, 0, el.width, el.height).data.some(value => value)
  ));
  assert.deepEqual(errors, []);
  console.log("PASS archive selection, stacked windows, drawing history, navigation, preferences, blocked storage and phone touch input");
});
