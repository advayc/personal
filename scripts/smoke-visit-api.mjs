// Opt in with: node scripts/smoke-visit-api.mjs /path/to/qa.env [--reports]
// Run a local Next instance with a disposable Redis database and the same synthetic
// VISITS_ADMIN_PASSWORD, VISITS_REDIS_URL, SITE_PORT and REDIS_PORT as this fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createClient } from "@redis/client";

const fixture = process.argv[2];
if (!fixture || !/(^|\/)qa\.env$/.test(fixture)) throw new Error("Pass an explicit synthetic qa.env file.");
const { VISITS_ADMIN_PASSWORD: password, VISITS_REDIS_URL, SITE_PORT, REDIS_PORT, VERCEL, VERCEL_ENV } =
  parseEnv(await readFile(fixture, "utf8"));
assert.ok(password && /^[a-f0-9]{64}$/.test(password) && !VERCEL_ENV && VERCEL !== "1", "Requires a local QA configuration");
const port = (value) => /^[1-9]\d{3,4}$/.test(value) && Number(value) <= 65535;
assert.ok(port(SITE_PORT) && port(REDIS_PORT) && SITE_PORT !== REDIS_PORT, "Requires distinct local ports");
const origin = `http://127.0.0.1:${SITE_PORT}`;
const redisUrl = new URL(VISITS_REDIS_URL);
assert.ok(redisUrl.protocol === "redis:" && redisUrl.hostname === "127.0.0.1" && redisUrl.port === REDIS_PORT, "Requires loopback Redis");
const db = createClient({ url: redisUrl.href, socket: { connectTimeout: 1_500, reconnectStrategy: false } });
const namespace = "portfolio:visits:v1";
const streams = { events: 2_000, automation: 500, unknown: 250 };
const ids = new Set();
const sessionId = randomUUID();
const start = Date.now() - 5_000;

function view(overrides = {}) {
  const eventId = randomUUID();
  ids.add(eventId);
  return { path: "/", navigation: "navigate", sessionId, eventId, signals: { webdriver: false, interacted: false }, ...overrides };
}

async function post(endpoint, body, status, headers = {}) {
  const response = await fetch(`${origin}/api/visits/${endpoint}`, {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(5_000),
    headers: {
      origin, "sec-fetch-site": "same-origin", "content-type": "application/json",
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, status, `Unexpected ${endpoint} response`);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  return response;
}

// Only inspect rows from this run. Redis rewrites the sorted-set member when a receipt arrives.
async function rows() {
  const result = [];
  for (const name of Object.keys(streams)) {
    const key = `${namespace}:${name}`;
    for (const raw of await db.zRangeByScore(key, start, "+inf")) {
      let visit;
      try { visit = JSON.parse(raw); } catch { continue; }
      if (ids.has(visit?.id)) result.push({ key, raw, visit });
    }
  }
  return result;
}

await db.connect();
try {
  // Refuse to run if retention trimming could remove another fixture.
  for (const [name, capacity] of Object.entries(streams)) {
    const key = `${namespace}:${name}`;
    assert.ok(await db.zCard(key) < capacity - 20, "Use a small disposable fixture");
    assert.equal(await db.zCount(key, "-inf", Date.now() - 30 * 86_400_000 + 60_000), 0, "Use fresh fixture data");
  }
  const streamSizes = () => Promise.all(Object.keys(streams).map(name => db.zCard(`${namespace}:${name}`)));
  const beforeExclusions = await streamSizes();
  const crossSite = { origin: "https://other.invalid", "sec-fetch-site": "cross-site" };
  await post("admin", { action: "login" }, 403, crossSite);
  const denied = await post("admin", { action: "login", password: "incorrect" }, 303);
  assert.ok(!denied.headers.has("set-cookie"));
  const login = await post("admin", { action: "login", password }, 303);
  const header = login.headers.get("set-cookie");
  assert.ok(header?.includes("HttpOnly") && header.includes("SameSite=Lax"));
  const auth = { cookie: header.split(";", 1)[0] };
  await post("collect", view(), 403, crossSite);
  await post("collect", view({ path: "/admin" }), 400);
  for (const headers of [{ dnt: "1" }, { "sec-gpc": "1" }, auth, { "user-agent": "LinkedInBot/1.0" }]) {
    await post("collect", view({ requestReceipt: true }), 204, headers);
  }
  assert.deepEqual(await streamSizes(), beforeExclusions, "Excluded requests must not enter any stream");

  const first = view({
    requestReceipt: true, sequence: 1, referrer: "jobs.ashbyhq.com", referrerPath: "/example/123",
    refTag: "qa", utmCampaign: "summer", documentViewId: randomUUID(),
    ip: "192.0.2.1", ipSource: "Vercel", city: "Ignored", country: "US",
  });
  const untrusted = {
    "x-vercel-forwarded-for": "192.0.2.1", "x-forwarded-for": "192.0.2.1", "x-real-ip": "192.0.2.1",
    "x-vercel-ip-country": "US", "x-vercel-ip-city": "Ignored", "x-vercel-waf-source": "vpn",
  };
  const { receipt } = await (await post("collect", first, 200, untrusted)).json();
  assert.ok(typeof receipt === "string" && receipt.length > 0);
  const duplicate = await (await post("collect", first, 200, untrusted)).json();
  assert.ok(duplicate.receipt === receipt, "Retry must return the original receipt");
  const stored = await rows();
  assert.equal(stored.length, 1);
  const { id, at, ip, ipSource, ipHeader, country, city, proxyFlags, traffic, referrerPath, documentViewId } = stored[0].visit;
  assert.equal(id, first.eventId);
  assert.deepEqual({ ip, ipSource, ipHeader, country, city, proxyFlags }, {
    ip: "127.0.0.1", ipSource: "socket", ipHeader: "socket", country: null, city: null, proxyFlags: undefined,
  });
  assert.equal(referrerPath, "/example");
  assert.equal(documentViewId, undefined);
  assert.equal(traffic, "browser");
  assert.equal(stored[0].visit.sequence, 1);

  const update = { eventId: id, path: "/", interactionReceipt: receipt };
  await post("collect", { ...update, path: "/writing" }, 400);
  await post("collect", { ...update, eventId: randomUUID() }, 400);
  await post("collect", { ...update, interactionReceipt: receipt + "0" }, 400);
  await post("collect", update, 204, { "sec-gpc": "1" });
  assert.equal((await rows())[0].visit.traffic, "browser");
  await post("collect", update, 204);
  assert.equal((await rows())[0].visit.traffic, "interaction");
  await post("collect", update, 204);
  const upgraded = await rows();
  assert.equal(upgraded.length, 1);
  assert.equal(upgraded[0].visit.traffic, "interaction");
  assert.equal(upgraded[0].visit.at, at);

  const recorded = { id, at };
  const local = { ...recorded, mode: "local" };
  await post("lookup", local, 401);
  await post("lookup", local, 403, { ...auth, ...crossSite });
  await post("lookup", { ...local, id: randomUUID() }, 404, auth);
  await post("lookup", { ...local, at: at + 1 }, 404, auth);
  await post("lookup", { ...recorded, mode: "invalid" }, 400, auth);
  const localResult = await (await post("lookup", { ...local, ip: "8.8.8.8" }, 200, auth)).json();
  assert.deepEqual(localResult, { localEstimate: null });
  await post("lookup", recorded, 401);
  await post("lookup", recorded, 403, { ...auth, ...crossSite });
  await post("lookup", { ip: "10.0.0.1" }, 400, auth);
  await post("lookup", { id, at: String(at) }, 400, auth);
  await post("lookup", { id: randomUUID(), at }, 404, auth);
  await post("lookup", { id, at: at - 1 }, 404, auth);
  await post("lookup", { id, at: at - 31 * 86_400_000 }, 404, auth);
  const lookup = await (await post("lookup", recorded, 200, auth)).json();
  const live = await (await post("lookup", { ...recorded, mode: "live" }, 200, auth)).json();
  assert.equal(live.ip, ip);
  assert.equal(live.public, false);
  assert.equal(lookup.ip, ip);
  assert.equal(lookup.public, false);
  for (const field of ["location", "registration", "routing", "reverseDns", "torExit"]) assert.equal(lookup[field], null);

  const search = { action: "search", q: "::ffff:127.0.0.1" };
  await post("admin", search, 401);
  const redirect = await post("admin", search, 303, auth);
  assert.match(redirect.headers.get("location") ?? "", /^\/admin\?address=[a-f0-9]{32}$/);

  const spa = view({ sequence: 2, path: "/writing", navigation: "spa", previousPath: "/", internal: true, documentViewId: id });
  const restored = view({ sequence: "3", navigation: "restore", documentViewId: id });
  const webdriver = view({ sequence: 4, signals: { webdriver: true, interacted: true }, navigation: "spa", documentViewId: id });
  const unknown = view({ sequence: 5, signals: {}, navigation: "invalid" });
  for (const payload of [spa, restored, webdriver, unknown]) await post("collect", payload, 204);
  const collected = await rows();
  assert.equal(collected.length, 5);
  const get = (payload) => collected.find(({ visit }) => visit.id === payload.eventId);
  for (const [payload, stream, kind] of [[webdriver, "automation", "webdriver"], [unknown, "unknown", "unconfirmed"]]) {
    const row = get(payload);
    assert.equal(row.key, `${namespace}:${stream}`);
    assert.equal(row.visit.traffic, kind);
    assert.equal(row.visit.sessionId, null);
    assert.equal(row.visit.sequence, undefined);
    assert.equal(row.visit.documentViewId, undefined);
  }
  assert.equal(get(unknown).visit.navigation, null);
  assert.equal(get(spa).visit.sequence, 2);
  assert.equal(get(restored).visit.sequence, undefined);
  for (const payload of [spa, restored]) {
    const { visit } = get(payload);
    assert.equal(visit.navigation, payload.navigation);
    assert.equal(visit.sessionId, sessionId);
    assert.equal(visit.documentViewId, id);
  }
  // Submit a reload and its next view before the original arrival. Unlike a
  // document pointer alone, the tab sequence can resolve the delayed reload.
  const delayed = randomUUID();
  const entry = view({ sessionId: delayed, sequence: 1, referrer: "jobs.lever.co", referrerPath: "/example" });
  const reload = view({ sessionId: delayed, sequence: 2, navigation: "reload" });
  const next = view({ sessionId: delayed, sequence: 3, navigation: "spa", internal: true, path: "/writing", documentViewId: reload.eventId });
  for (const payload of [next, reload, entry]) await post("collect", payload, 204);
  const report = await fetch(`${origin}/admin?session=${delayed}&section=places`, { headers: auth, signal: AbortSignal.timeout(10_000) });
  assert.equal(report.status, 200);
  assert.match(report.headers.get("cache-control") ?? "", /no-store/);
  const page = (await report.text()).match(/<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/);
  assert.ok(page);
  const { dashboard } = JSON.parse(page[1]).props.pageProps;
  assert.equal(dashboard.arrivals, 1);
  assert.deepEqual(dashboard.placePoints, []);
  const ordered = dashboard.days.flatMap((day) => day.visits).sort((a, b) => a.position - b.position);
  assert.deepEqual(ordered.map((row) => row.id), [entry.eventId, reload.eventId, next.eventId]);
  assert.ok(ordered.every((row) => row.organization === "example" && row.sourceKey === "lever"));
  if (process.argv.includes("--reports")) await checkReportNavigation(auth.cookie, delayed);
  const logout = await post("admin", { action: "logout" }, 303, auth);
  assert.ok(logout.headers.get("set-cookie")?.includes("Max-Age=0"));
  console.log("PASS: local capture, privacy exclusions, out-of-order sessions, signed upgrades, authentication and retained-IP lookup.");
} finally {
  try {
    for (const { key, raw } of await rows()) await db.zRem(key, raw);
    if (ids.size) await db.del(Array.from(ids, (id) => `${namespace}:seen:${id}`));
    assert.equal((await rows()).length, 0, "Synthetic rows left behind");
  } finally {
    await db.close();
  }
}

async function checkReportNavigation(cookie, session) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    const page = await browser.newPage({ serviceWorkers: "block", extraHTTPHeaders: { DNT: "1" } });
    page.setDefaultTimeout(8_000);
    const [name, value] = cookie.split("=");
    await page.context().addCookies([{ name, value, url: origin, httpOnly: true }]);
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const requests = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith("/admin.json")) requests.push(url.searchParams.get("section"));
    });
    await page.clock.install();
    await page.goto(`${origin}/admin?session=${session}`);
    const select = async (section, label) => {
      await page.getByRole("button", { name: label }).click();
      await page.waitForURL((url) => url.searchParams.get("section") === section);
      assert.equal(await page.locator("form[role=search] input[name=section]").inputValue(), section);
      const sections = await page.locator('main a[href^="/admin"]').evaluateAll((links) =>
        links.map((link) => new URL(link.href).searchParams.get("section")));
      assert.ok(sections.length && sections.every((value) => value === section));
    };
    await select("companies", "companies & links");
    await select("origins", "origins");
    await page.clock.fastForward(20_000);
    await select("companies", "companies & links");
    assert.deepEqual(requests, []);
    // A panel switch must neither move the deadline nor refresh the original URL.
    const refresh = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith("/admin.json"));
    await page.clock.fastForward(11_000);
    await refresh;
    assert.deepEqual(requests, ["companies"]);

    await select("origins", "origins");
    await page.locator('[aria-label="Traffic type"] a[href*="traffic=interaction"]').click();
    const showing = (count) => page.waitForFunction((expected) =>
      Number(document.querySelector("main dl dd")?.textContent) === expected, count);
    await showing(0);
    await select("companies", "companies & links");
    await page.goBack();
    await showing(3);
    await page.goForward();
    await showing(0);
    assert.deepEqual(requests, ["companies", "origins", "origins", "companies"]);
    await select("places", "pages & places");
    await select("origins", "origins");
    await select("places", "pages & places");
    assert.deepEqual(requests.slice(4), ["places"], "even an empty set of loaded points can be reused");
    await page.getByRole("button", { name: "sign out" }).click();
    await page.locator("input[name=password]").waitFor();
    await page.goBack();
    await page.locator("input[name=password]").waitFor();
    console.log("PASS: report reuse, deadline, filter history, map data and logout.");
  } finally {
    await browser.close();
  }
}
