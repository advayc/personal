import assert from "node:assert/strict";
import { isDocumentRequest, reportedAutomation, verifiedCrawlerTraffic } from "../src/lib/visits/requestTraffic.ts";
import { isAutomationTraffic, trafficOf } from "../src/lib/visits/traffic.ts";

const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const inspection = "Mozilla/5.0 (compatible; Google-InspectionTool/1.0)";
const otherGoogle = "Mozilla/5.0 (compatible; GoogleOther) Chrome/140.0.0.0 Safari/537.36";
const ads = "AdsBot-Google (+http://www.google.com/adsbot.html)";
const preview = "Mozilla/5.0 (compatible; Google Web Preview) Chrome/140.0.0.0 Safari/537.36";
const agent = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)";
const cloud = "Mozilla/5.0 (compatible; Google-Apps-Script; beanserver; +https://script.google.com; id: EXAMPLE)";
const bing = "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)";
const microsoftPreview = "Mozilla/5.0 (compatible; MicrosoftPreview/2.0; +https://aka.ms/MicrosoftPreview)";
const chrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

for (const signature of [googlebot, inspection, otherGoogle, ads, preview, agent, cloud, bing, microsoftPreview]) {
  assert.equal(reportedAutomation(signature), true, signature);
}
assert.equal(reportedAutomation(chrome), false);
assert.equal(isDocumentRequest("GET", new Headers({ "next-router-segment-prefetch": "1" })), false);

const base = "https://developers.google.com/static/crawling/ipranges/";
const microsoft = "https://www.bing.com/toolbox/bingbot.json";
const feeds = new Map([
  [`${base}common-crawlers.json`, [{ ipv4Prefix: "192.0.2.0/24" }, { ipv6Prefix: "2001:db8:1::/48" }]],
  [`${base}special-crawlers.json`, [{ ipv4Prefix: "198.51.100.0/24" }]],
  [`${base}user-triggered-fetchers-google.json`, [{ ipv6Prefix: "2001:db8:2::/48" }]],
  [`${base}user-triggered-agents.json`, [{ ipv6Prefix: "2001:db8:3::/48" }]],
  [microsoft, [{ ipv4Prefix: "203.0.113.0/24" }]],
]);
const calls = new Map();
const originalFetch = globalThis.fetch;
const originalNow = Date.now;
let clock = originalNow();
let agentFeedDown = true;

try {
  Date.now = () => clock;
  globalThis.fetch = async (url, options) => {
    calls.set(url, (calls.get(url) ?? 0) + 1);
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.body, undefined);
    assert.ok(feeds.has(url), `unexpected feed ${url}`);
    if (agentFeedDown && url.endsWith("/user-triggered-agents.json")) return new Response(null, { status: 503 });
    return Response.json({ prefixes: feeds.get(url) });
  };

  for (const [signature, ip] of [
    [chrome, "192.0.2.7"],
    [googlebot, null],
    [googlebot, "not-an-ip"],
    [cloud, "2001:db8:2::1"],
    [microsoftPreview, "203.0.113.7"],
    [`${googlebot} ${inspection}`, "192.0.2.7"],
    ["NotGooglebot/2.1", "192.0.2.7"],
  ]) {
    assert.equal(await verifiedCrawlerTraffic(signature, ip), null, signature);
  }
  assert.equal(calls.size, 0);

  assert.deepEqual(await Promise.all([
    verifiedCrawlerTraffic(googlebot, "192.0.2.7"),
    verifiedCrawlerTraffic(inspection, "2001:db8:1::7"),
    verifiedCrawlerTraffic(otherGoogle, "192.0.2.7"),
  ]), ["google", "google_inspection", "google"]);
  assert.equal(calls.get(`${base}common-crawlers.json`), 1);
  assert.equal(await verifiedCrawlerTraffic(inspection, "198.51.100.7"), null);
  assert.equal(await verifiedCrawlerTraffic(ads, "198.51.100.7"), "google");
  assert.equal(await verifiedCrawlerTraffic(ads, "192.0.2.7"), null);
  assert.equal(await verifiedCrawlerTraffic(preview, "2001:db8:2::7"), "google_fetcher");
  assert.equal(await verifiedCrawlerTraffic(bing, "203.0.113.7"), "bing");
  assert.equal(await verifiedCrawlerTraffic(bing, "192.0.2.7"), null);

  assert.deepEqual(await Promise.all([
    verifiedCrawlerTraffic(agent, "2001:db8:3::7"),
    verifiedCrawlerTraffic(agent, "2001:db8:3::7"),
  ]), [null, null]);
  agentFeedDown = false;
  assert.equal(await verifiedCrawlerTraffic(agent, "2001:db8:3::7"), null);
  assert.equal(calls.get(`${base}user-triggered-agents.json`), 1);
  clock += 5 * 60 * 1000;
  assert.equal(await verifiedCrawlerTraffic(agent, "2001:db8:3::7"), "google_fetcher");
  assert.equal(calls.get(`${base}user-triggered-agents.json`), 2);

  for (const kind of ["google", "google_inspection", "google_fetcher", "bing"]) {
    assert.equal(trafficOf({ traffic: kind }), kind);
    assert.equal(isAutomationTraffic(kind), true);
  }
} finally {
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
}

console.log("PASS: Google/Bing user agents, feed-specific IPv4/IPv6 verification, spoof/ambiguous abstention, and cached failure recovery.");
