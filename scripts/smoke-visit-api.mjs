// Opt in with: node scripts/smoke-visit-api.mjs /path/to/qa.env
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
  assert.equal((await rows()).length, 0, "Excluded requests must not enter any stream");

  const first = view({
    requestReceipt: true, referrer: "jobs.ashbyhq.com", referrerPath: "/example/123",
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

  const update = { eventId: id, path: "/", interactionReceipt: receipt };
  await post("collect", { ...update, path: "/writing" }, 400);
  await post("collect", { ...update, eventId: randomUUID() }, 400);
  await post("collect", { ...update, interactionReceipt: receipt + "0" }, 400);
  await post("collect", update, 204, { "sec-gpc": "1" });
  assert.equal((await rows())[0].visit.traffic, "browser");
  await post("collect", update, 204);
  await post("collect", update, 204);
  const upgraded = await rows();
  assert.equal(upgraded.length, 1);
  assert.equal(upgraded[0].visit.traffic, "interaction");
  assert.equal(upgraded[0].visit.at, at);

  const recorded = { id, at };
  await post("lookup", recorded, 401);
  await post("lookup", recorded, 403, { ...auth, ...crossSite });
  await post("lookup", { ip: "10.0.0.1" }, 400, auth);
  await post("lookup", { id, at: String(at) }, 400, auth);
  await post("lookup", { id: randomUUID(), at }, 404, auth);
  await post("lookup", { id, at: at - 1 }, 404, auth);
  await post("lookup", { id, at: at - 31 * 86_400_000 }, 404, auth);
  const lookup = await (await post("lookup", recorded, 200, auth)).json();
  assert.equal(lookup.ip, ip);
  assert.equal(lookup.public, false);
  for (const field of ["location", "registration", "routing", "reverseDns", "torExit"]) assert.equal(lookup[field], null);

  const search = { action: "search", q: "::ffff:127.0.0.1" };
  await post("admin", search, 401);
  const redirect = await post("admin", search, 303, auth);
  assert.match(redirect.headers.get("location") ?? "", /^\/admin\?address=[a-f0-9]{32}$/);
  const logout = await post("admin", { action: "logout" }, 303, auth);
  assert.ok(logout.headers.get("set-cookie")?.includes("Max-Age=0"));

  const spa = view({ path: "/writing", navigation: "spa", previousPath: "/", internal: true, documentViewId: id });
  const restored = view({ navigation: "restore", documentViewId: id });
  const webdriver = view({ signals: { webdriver: true, interacted: true }, navigation: "spa", documentViewId: id });
  const unknown = view({ signals: {}, navigation: "invalid" });
  for (const payload of [spa, restored, webdriver, unknown]) await post("collect", payload, 204);
  const collected = await rows();
  assert.equal(collected.length, 5);
  const get = (payload) => collected.find(({ visit }) => visit.id === payload.eventId);
  for (const [payload, stream, kind] of [[webdriver, "automation", "webdriver"], [unknown, "unknown", "unconfirmed"]]) {
    const row = get(payload);
    assert.equal(row.key, `${namespace}:${stream}`);
    assert.equal(row.visit.traffic, kind);
    assert.equal(row.visit.sessionId, null);
    assert.equal(row.visit.documentViewId, undefined);
  }
  assert.equal(get(unknown).visit.navigation, null);
  for (const payload of [spa, restored]) {
    const { visit } = get(payload);
    assert.equal(visit.navigation, payload.navigation);
    assert.equal(visit.sessionId, sessionId);
    assert.equal(visit.documentViewId, id);
  }
  console.log("PASS: local capture, privacy exclusions, sessions, signed upgrades, authentication and retained-IP lookup.");
} finally {
  try {
    for (const { key, raw } of await rows()) await db.zRem(key, raw);
    if (ids.size) await db.del(Array.from(ids, (id) => `${namespace}:seen:${id}`));
    assert.equal((await rows()).length, 0, "Synthetic rows left behind");
  } finally {
    await db.close();
  }
}
