import assert from "node:assert/strict";
import { isDocumentRequest, isVerifiedGoogleCrawler, reportedAutomation } from "../src/lib/visits/requestTraffic.ts";
import { browserTraffic, dashboardTraffic, isAutomationTraffic, matchesTraffic, trafficGroup, trafficOf } from "../src/lib/visits/traffic.ts";
import { nextTabView } from "../src/lib/visits/tabSession.ts";
import { connectionIp } from "../src/lib/visits/connectionIp.ts";
import { captureLocation } from "../src/lib/visits/captureLocation.ts";
import { lookupAddress, lookupIp } from "../src/lib/visits/ipLookup.ts";
import { campaignTag, publicReferrerPath, referringDomain } from "../src/lib/visits/shared.ts";
import { sourceOf } from "../src/lib/visits/source.ts";

for (const [host, key] of [
  ["www.linkedin.com", "linkedin"], ["lnkd.in", "linkedin"], ["github.com", "github"],
  ["mobile.twitter.com", "x"], ["t.co", "x"], ["x.com", "x"],
  ["l.instagram.com", "instagram"], ["android-app://com.instagram.android", "instagram"],
  ["scholar.google.ca", "scholar"], ["news.google.com", "googlenews"], ["gemini.google.com", "gemini"],
  ["github.com.example.org", "other"], ["google.example.org", "other"],
]) {
  assert.equal(sourceOf({ referrer: host, utmSource: "SomethingElse" }).key, key, host);
}
assert.equal(sourceOf({}).key, "unknown");
assert.equal(sourceOf({ referrer: null, utmSource: null, refTag: null }).key, "unknown");
assert.equal(sourceOf({ referrer: null, tag: "twitter" }).label, "X / Twitter (link tag)");
assert.equal(sourceOf({ utmSource: "github" }).label, "GitHub (link tag)");
assert.equal(sourceOf({ referrer: "github.com", utmSource: "linkedin" }).key, "github");
assert.equal(sourceOf({ internal: true, utmSource: "github" }).key, "internal");
assert.equal(sourceOf({ agent: "Mozilla/5.0 Instagram 332.0" }).label, "Instagram (in-app browser)");
assert.equal(sourceOf({ referrer: "github.com", agent: "Instagram 332.0" }).key, "github");
assert.equal(referringDomain("WWW.Advay.ca", "advayc.ca"), null);
assert.equal(referringDomain("www.linkedin.com", "advay.ca"), "www.linkedin.com");
assert.equal(referringDomain("github..com", "advay.ca"), null);
assert.equal(referringDomain("localhost", "advay.ca"), null);
assert.equal(referringDomain("127.0.0.1", "advay.ca"), null);
assert.equal(publicReferrerPath("www.linkedin.com", "/in/example"), "/in/example");
assert.equal(publicReferrerPath("github.com", "/owner/repo?token=secret"), null);
assert.equal(publicReferrerPath("unknown.example", "/private"), null);
assert.equal(campaignTag("GitHub"), "GitHub");
assert.equal(campaignTag("https://example.org/private"), null);
assert.equal(connectionIp("203.0.113.8, 198.51.100.1", null, true), null);
assert.equal(connectionIp("garbage, 198.51.100.1", null, true), null);
assert.equal(connectionIp(["203.0.113.8", "198.51.100.1"], null, true), null);
assert.equal(connectionIp(" 2001:db8::1 ", null, true), "2001:db8::1");
assert.equal(connectionIp(null, "203.0.113.8", true), null);
assert.equal(connectionIp("not-an-ip", "203.0.113.8", false), "203.0.113.8");
assert.equal(connectionIp('{"ip":"1.1.1.1"}', null, true), null);
const geoHeaders = {
  "x-vercel-ip-city": "Montr%C3%A9al",
  "x-vercel-ip-country": "CA",
  "x-vercel-ip-country-region": "QC",
  "x-vercel-ip-latitude": "45.5019",
  "x-vercel-ip-longitude": "-73.5674",
  "x-vercel-ip-timezone": "America/Toronto",
};
assert.deepEqual(captureLocation((key) => geoHeaders[key], true), {
  city: "Montréal", country: "CA", region: "QC", captureTimeZone: "America/Toronto",
  captureCoordinates: { latitude: 45.5019, longitude: -73.5674 },
});
assert.equal(captureLocation((key) => geoHeaders[key], false).captureCoordinates, null);
assert.equal(captureLocation((key) => key.endsWith("-latitude") ? "nan" : geoHeaders[key], true).captureCoordinates, null);
assert.equal(captureLocation((key) => key.endsWith("-city") ? null : geoHeaders[key], true).captureCoordinates, null);
assert.equal(lookupAddress("::ffff:808:808"), "8.8.8.8");
assert.equal(lookupAddress("0:0:0:0:0:ffff:8.8.8.8"), "8.8.8.8");
assert.equal(lookupAddress("fe80::1%en0"), null);
assert.equal(await lookupIp("example.com"), null);
assert.equal((await lookupIp("::ffff:127.0.0.1")).public, false);
const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const chrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

assert.equal(reportedAutomation(googlebot), true);
assert.equal(reportedAutomation("Twitterbot/1.0"), true);
assert.equal(reportedAutomation("curl/8.0.1"), true);
assert.equal(reportedAutomation(chrome), false);
assert.equal(reportedAutomation(""), false);
assert.equal(dashboardTraffic({ agent: chrome }, reportedAutomation), "legacy_browser");
assert.equal(dashboardTraffic({ agent: googlebot }, reportedAutomation), "bot");
assert.equal(dashboardTraffic({ agent: "" }, reportedAutomation), "legacy");
assert.equal(dashboardTraffic({ traffic: "google", agent: googlebot }, reportedAutomation), "google");
assert.equal(trafficGroup("interaction"), "browser");
assert.equal(trafficGroup("google"), "automation");
assert.equal(trafficGroup("legacy"), "unknown");

assert.equal(browserTraffic({ interacted: true, webdriver: false }), "interaction");
assert.equal(browserTraffic({ interacted: false, webdriver: false }), "browser");
assert.equal(browserTraffic({ interacted: true, webdriver: true }), "webdriver");
for (const incomplete of [undefined, {}, { interacted: true }, { interacted: "true", webdriver: "true" }]) {
  assert.equal(browserTraffic(incomplete), "unconfirmed");
}
const preview = "Mozilla/5.0 (compatible; Slackbot-LinkExpanding 1.0; +https://api.slack.com/robots)";
assert.equal(reportedAutomation(preview), true);
assert.equal(dashboardTraffic({ traffic: "browser", agent: preview }, reportedAutomation), "preview");
assert.equal(matchesTraffic("preview", "automation"), true);
assert.equal(matchesTraffic("bot", "preview"), false);
assert.equal(matchesTraffic("google", "bing"), false);
assert.equal(matchesTraffic("browser", "interaction"), false);
assert.equal(matchesTraffic("interaction"), true);
for (const kind of ["legacy", "legacy_browser", "unconfirmed", "bot", "preview", "webdriver"]) {
  assert.equal(matchesTraffic(kind), false);
  assert.equal(matchesTraffic(kind, "all"), true);
}
assert.equal(trafficGroup("unconfirmed"), "unknown");
assert.equal(trafficOf({}), "legacy");
assert.equal(trafficOf({ traffic: "human" }), "legacy");
assert.equal(isAutomationTraffic("interaction"), false);
assert.equal(isAutomationTraffic("browser"), false);
assert.equal(isAutomationTraffic("legacy"), false);
assert.equal(isAutomationTraffic("bot"), true);
assert.equal(isAutomationTraffic("google"), true);
assert.equal(isAutomationTraffic("webdriver"), true);

assert.equal(isDocumentRequest("GET", new Headers()), true);
assert.equal(isDocumentRequest("GET", new Headers({ "sec-fetch-dest": "document", accept: "text/html" })), true);
for (const headers of [
  { "sec-purpose": "prefetch;prerender" },
  { "x-nextjs-data": "1" },
  { "next-router-prefetch": "1" },
  { "sec-fetch-dest": "empty" },
  { "x-moz": "prefetch" },
  { accept: "application/json" },
]) {
  assert.equal(isDocumentRequest("GET", new Headers(headers)), false);
}
assert.equal(isDocumentRequest("HEAD", new Headers()), false);

const originalNow = Date.now;
const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
const storage = new Map();
let now = originalNow();
try {
  Date.now = () => now;
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  } });
  const { sessionId: first, sequence } = nextTabView();
  assert.equal(sequence, 1);
  assert.match(first, /^[a-f0-9-]{36}$/);
  now += 29 * 60_000;
  assert.deepEqual(nextTabView(), { sessionId: first, sequence: 2 });
  now += 30 * 60_000;
  const rotated = nextTabView();
  assert.notEqual(rotated.sessionId, first);
  assert.equal(rotated.sequence, 1);
  storage.set("portfolio-visit-session", `${first}|${now}`);
  assert.deepEqual(nextTabView(), { sessionId: first, sequence: 1 });
  storage.set("portfolio-visit-session", `${first}|${now}|1000000`);
  const full = nextTabView();
  assert.notEqual(full.sessionId, first);
  assert.equal(full.sequence, 1);
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get() { throw new Error("disabled"); } });
  assert.equal(nextTabView(), undefined);
} finally {
  Date.now = originalNow;
  if (storageDescriptor) Object.defineProperty(globalThis, "sessionStorage", storageDescriptor);
  else delete globalThis.sessionStorage;
}

const fetchBefore = globalThis.fetch;
let feedCalls = 0;
try {
  globalThis.fetch = async (url) => {
    feedCalls++;
    assert.equal(url, "https://developers.google.com/static/crawling/ipranges/common-crawlers.json");
    return Response.json({ prefixes: [{ ipv4Prefix: "192.0.2.0/24" }, { ipv6Prefix: "2001:db8::/48" }] });
  };
  assert.equal(await isVerifiedGoogleCrawler(chrome, "192.0.2.1"), false);
  assert.equal(await isVerifiedGoogleCrawler(googlebot, null), false);
  assert.equal(feedCalls, 0);
  assert.deepEqual(await Promise.all([
    isVerifiedGoogleCrawler(googlebot, "192.0.2.1"),
    isVerifiedGoogleCrawler(googlebot, "2001:db8::1"),
    isVerifiedGoogleCrawler(googlebot, "198.51.100.1"),
  ]), [true, true, false]);
  assert.equal(feedCalls, 1);
} finally {
  globalThis.fetch = fetchBefore;
}
console.log("PASS: visit attribution, evidence sanitization, traffic signals, document filtering, and Google crawler range matching.");
