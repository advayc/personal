// node scripts/check-visit-estimates.mjs /path/to/qa.env
// Use a local production build and empty disposable Redis as in smoke-visit-api.mjs.
// The browser intercepts every lookup, so no address is sent to an external service.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createClient } from "@redis/client";
import { chromium } from "playwright";

const fixture = process.argv[2];
assert.match(fixture, /(^|\/)qa\.env$/);
const { VISITS_ADMIN_PASSWORD: password, VISITS_REDIS_URL, SITE_PORT, REDIS_PORT, VERCEL, VERCEL_ENV } =
  parseEnv(await readFile(fixture, "utf8"));
assert.ok(!VERCEL_ENV && VERCEL !== "1" && /^[a-f0-9]{64}$/.test(password));
assert.ok([SITE_PORT, REDIS_PORT].every((port) => /^[1-9]\d{3,4}$/.test(port) && Number(port) <= 65535) && SITE_PORT !== REDIS_PORT);
const origin = `http://127.0.0.1:${SITE_PORT}`;
const redis = new URL(VISITS_REDIS_URL);
assert.ok(redis.protocol === "redis:" && redis.hostname === "127.0.0.1" && redis.port === REDIS_PORT);
const db = createClient({ url: redis.href, socket: { connectTimeout: 1_500, reconnectStrategy: false } });
const sessionId = randomUUID();
const at = Date.now() - 1000;
const visits = [0, 1].map((i) => ({
  id: randomUUID(), at: at - i, sessionId, path: "/", traffic: "browser", ip: "8.8.8.8",
}));
const key = "portfolio:visits:v1:events";
const members = visits.map((visit) => ({ score: visit.at, value: JSON.stringify(visit) }));
let browser;
await db.connect();
try {
  assert.equal(await db.dbSize(), 0, "Use an empty disposable Redis");
  await db.zAdd(key, members);
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: [
    "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    "--proxy-server=http://127.0.0.1:1", "--proxy-bypass-list=127.0.0.1",
  ] });
  const page = await browser.newPage({ serviceWorkers: "block", extraHTTPHeaders: { DNT: "1" } });
  page.setDefaultTimeout(8_000);
  const login = await page.request.post(`${origin}/api/visits/admin`, {
    headers: { origin, "sec-fetch-site": "same-origin" }, data: { action: "login", password }, maxRedirects: 0,
  });
  assert.equal(login.status(), 303);
  const calls = [];
  const estimate = { source: "dbip", country: "CA", city: "Sample", coordinates: { latitude: 44, longitude: -79 } };
  let reply = "success";
  let liveStatus = 401;
  let held;
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname !== "/api/visits/lookup") return route.continue();
    const body = req.postDataJSON();
    calls.push(body);
    if (body.mode === "live") return route.fulfill({ status: liveStatus });
    if (reply === "offline") return route.abort();
    if (reply === "hold") await held.promise;
    const status = reply === "denied" ? 401 : 200;
    return route.fulfill({ status, json: { localEstimate: reply === "missing" ? null : estimate } });
  });
  const advanceTo = (ms) => page.clock.setFixedTime(new Date(at + ms));
  await advanceTo(0);
  await page.goto(`${origin}/admin?session=${sessionId}`);
  const rows = page.locator("main ol details");
  const first = rows.first();
  const toggle = (row = first) => row.locator("summary").click();
  const close = async (row = first) => {
    await toggle(row);
    await row.locator("h3").first().waitFor({ state: "detached" });
    assert.equal(await row.locator("figure").count(), 0);
  };
  const open = async (row = first) => {
    await toggle(row);
    await row.locator('a[href="https://db-ip.com"]').waitFor();
    await row.locator("figure svg").first().waitFor();
  };
  const startPending = async () => {
    held = Promise.withResolvers();
    reply = "hold";
    const pending = page.waitForRequest("**/api/visits/lookup");
    await toggle();
    return pending;
  };

  for (reply of ["denied", "offline", "missing"]) {
    await toggle();
    await first.getByText(reply === "missing" ? /No saved or local/ : /local city check failed/).waitFor();
    await close();
  }
  const lookup = await startPending();
  const cancelled = page.waitForEvent("requestfailed", req => req === lookup);
  await close();
  await cancelled;
  reply = "success";
  await open();
  held.resolve();
  await close();
  await advanceTo(29_999);
  await open();
  await close();
  assert.equal(calls.length, 5, "Only a completed estimate can be reused");
  await advanceTo(30_000);
  await open();
  await close();
  assert.equal(calls.length, 6, "Reopening must not extend the original deadline");
  await open(rows.nth(1));
  await close(rows.nth(1));
  assert.deepEqual(calls.map(({ id }) => id), [...Array(6).fill(visits[0].id), visits[1].id]);

  await page.getByRole("link", { name: "7d", exact: true }).click();
  await page.locator('a[aria-current="true"]', { hasText: "7d" }).waitFor();
  await open();
  await close();
  assert.equal(calls.length, 8, "Same visit in a new report must be checked again");
  await page.goBack();
  await page.locator('a[aria-current="true"]', { hasText: "30d" }).waitFor();
  await open();
  await close();
  await page.reload();
  await open();
  await close();
  assert.equal(calls.length, 10, "History and full reload must discard the result");
  assert.ok(calls.every(({ mode, id, at }) => mode === "local" && visits.some((visit) => visit.id === id && visit.at === at)));
  await advanceTo(-1);
  await open();
  await close();
  assert.equal(calls.length, 11, "A clock rollback before the save time must force a new check");

  for (liveStatus of [401, 404]) {
    for (const overlap of [false, true]) {
      const start = calls.length;
      if (overlap) {
        await page.reload();
        await startPending();
      } else {
        await open();
      }
      await first.getByRole("button", { name: "Look up IP" }).click();
      await first.getByText(liveStatus === 401 ? /Your session expired/ : /no longer in the log/).waitFor();
      if (overlap) {
        reply = "success";
        held.resolve();
      }
      // Keep the current estimate visible but require a fresh check on reopen.
      await first.locator('a[href="https://db-ip.com"]').waitFor();
      await close();
      await open();
      await close();
      assert.deepEqual(calls.slice(start).map(({ mode }) => mode),
        overlap ? ["local", "live", "local"] : ["live", "local"], `Live ${liveStatus} must invalidate reuse`);
    }
  }
  await page.getByRole("button", { name: "sign out" }).click();
  await page.locator("input[name=password]").waitFor();
  await page.goBack();
  await page.locator("input[name=password]").waitFor();
  console.log("PASS: row-local estimates, errors, abort, expiry, clock rollback, live denials, overlap, refresh, history and logout.");
} finally {
  await browser?.close();
  await db.zRem(key, members.map(({ value }) => value));
  await db.close();
}
