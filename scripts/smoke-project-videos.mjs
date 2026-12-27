// Run against a local production build with an H.264-capable browser.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { projects } from "../src/lib/projects.ts";

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(["localhost", "127.0.0.1"].includes(hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const media = new Set();
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith(".mp4")) media.add(url.pathname + url.search);
  });
  await page.route(url => url.origin !== origin || url.pathname.startsWith("/api/"), route =>
    new URL(route.request().url()).origin === origin ? route.fulfill({ status: 204 }) : route.abort());

  // Keep the first preview pending until keyboard focus has moved away.
  await page.goto(origin + "/projects");
  const row = page.locator('.project-row:has(a[href="/projects/focus"])');
  const preview = await row.locator("button[aria-haspopup=dialog] video").elementHandle();
  const clip = "**/projects/focus-preview.mp4*";
  const stalled = Promise.withResolvers();
  await page.route(clip, async route => {
    await stalled.promise;
    await route.abort();
  }, { times: 1 });
  const pending = page.waitForRequest(clip);
  await row.locator("a.project-row-copy").focus();
  await page.keyboard.press("Tab");
  await pending;
  await page.keyboard.press("Tab");
  await page.waitForFunction(video =>
    video.paused && !video.hasAttribute("src") && video.networkState === video.NETWORK_EMPTY, preview);
  stalled.resolve();

  // Retry by mouse. A started clip must stay loaded when the pointer leaves.
  await row.locator("button[aria-haspopup=dialog]").hover();
  await page.waitForFunction(video => video.currentTime > 0.1, preview);
  await page.mouse.move(1, 1);
  await row.locator('video[data-visible="false"]').waitFor();
  await page.waitForTimeout(100);
  assert.ok(await preview.evaluate(video => video.paused && video.currentSrc && video.currentTime > 0));

  // Cover both an explicitly versioned clip and one with an unversioned preview.
  for (const slug of ["chess-tile-cnn", "ib-psychology"]) {
    const { demo } = projects.find(project => project.slug === slug);
    const base = "/projects/" + slug;
    const version = "?v=" + (demo.revision ?? 2);
    const clip = base + "-preview.mp4" + (demo.revision ? version : "");
    const film = base + "-demo.mp4" + version;
    media.clear();
    await page.goto(origin + base);
    const hero = page.locator("#demo");
    const opener = hero.getByRole("button", { name: /^Play .* demo with sound/ });
    await hero.getByRole("button", { name: "Pause preview (muted)" }).waitFor();
    assert.deepEqual([...media], [clip]);
    assert.ok(await opener.locator("video").evaluate(video => video.muted && !video.loop));

    await opener.press("Enter");
    const dialog = hero.getByRole("dialog");
    await dialog.locator("video").waitFor();
    assert.equal(await dialog.locator("video").getAttribute("src"), film);
    await page.waitForFunction(() => document.querySelector("dialog[open] video")?.currentTime > 0);
    assert.ok(media.has(film));
    const chapter = demo.chapters.at(-1);
    await dialog.getByRole("button", { name: chapter.label }).click();
    await dialog.locator('[aria-current="time"]').filter({ hasText: chapter.label }).waitFor();
    await page.keyboard.press("Escape");
    await hero.locator("dialog video").waitFor({ state: "detached" });
    assert.ok(await opener.evaluate(button => button === document.activeElement));
  }
  console.log("PASS silent project previews, on-demand films, chapters and keyboard controls");
} finally {
  await browser.close();
}
