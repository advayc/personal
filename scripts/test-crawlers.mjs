import assert from "node:assert/strict";
import { isDocumentRequest, reportedAutomation, verifiedCrawlerTraffic } from "../src/lib/visits/requestTraffic.ts";
import { dashboardTraffic, isAutomationTraffic, isLinkPreview, matchesTraffic, trafficOf } from "../src/lib/visits/traffic.ts";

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
const aiFeeds = [
  ["GPTBot", "gptbot", "https://openai.com/gptbot.json"],
  ["OAI-SearchBot", "oai_search", "https://openai.com/searchbot.json"],
  ["OAI-AdsBot", "oai_ads", "https://openai.com/adsbot.json"],
  ["ChatGPT-User", "chatgpt_user", "https://openai.com/chatgpt-user.json"],
  ["PerplexityBot", "perplexitybot", "https://www.perplexity.ai/perplexitybot.json"],
  ["Perplexity-User", "perplexity_user", "https://www.perplexity.ai/perplexity-user.json"],
];

for (const signature of [googlebot, inspection, otherGoogle, ads, preview, agent, cloud, bing, microsoftPreview]) {
  assert.equal(reportedAutomation(signature), true, signature);
}
assert.equal(reportedAutomation(chrome), false);
assert.equal(isDocumentRequest("GET", new Headers({ "next-router-segment-prefetch": "1" })), false);
for (const signature of [
  "WhatsApp/2.24.3.81 A", "WhatsApp/2.24.8 i", "Iframely/1.3.1 (+https://iframely.com/docs/about) Atlassian",
  `${chrome} (compatible; Bluesky Cardyb/1.1; +mailto:support@bsky.app)`, "Mozilla/5.0 (compatible; Embedly/0.2)",
]) {
  assert.equal(isLinkPreview(signature), true);
  assert.equal(reportedAutomation(signature), true);
  assert.equal(dashboardTraffic({ agent: signature, traffic: "browser" }, reportedAutomation), "preview");
}
for (const app of ["WhatsApp/2.24.8", "LinkedInApp/9.1", "Bluesky/1.1", "Instagram 333.1"]) {
  assert.equal(reportedAutomation(`${chrome} ${app}`), false, app);
}
assert.equal(isLinkPreview("Iframely-Processing/1.3.1"), false);

const base = "https://developers.google.com/static/crawling/ipranges/";
const microsoft = "https://www.bing.com/toolbox/bingbot.json";
const feeds = new Map([
  [`${base}common-crawlers.json`, [{ ipv4Prefix: "192.0.2.0/24" }, { ipv6Prefix: "2001:db8:1::/48" }]],
  [`${base}special-crawlers.json`, [{ ipv4Prefix: "198.51.100.0/24" }]],
  [`${base}user-triggered-fetchers-google.json`, [{ ipv6Prefix: "2001:db8:2::/48" }]],
  [`${base}user-triggered-agents.json`, [{ ipv6Prefix: "2001:db8:3::/48" }]],
  [microsoft, [{ ipv4Prefix: "203.0.113.0/24" }]],
  ...aiFeeds.map(([, , url], i) => [url, [{ ipv4Prefix: `192.0.2.${10 + i}/32` }]]),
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
    ["NotGPTBot/1.0", "192.0.2.10"],
    ["GPTBot/1.0fake", "192.0.2.10"],
    ["GPTBot/1.0 OAI-SearchBot/1.0", "192.0.2.10"],
    ["GPTBot/1.0 Twitterbot/1.0", "192.0.2.10"],
    ["GPTBot/1.0 Google-Apps-Script", "192.0.2.10"],
    ["ChatGPT-User/1.0", "2001:db8::1%en0"],
  ]) {
    assert.equal(await verifiedCrawlerTraffic(signature, ip), null, signature);
  }
  assert.equal(calls.size, 0);

  assert.deepEqual(await Promise.all([
    verifiedCrawlerTraffic(googlebot, "192.0.2.7"),
    verifiedCrawlerTraffic(googlebot, "2001:db8:1::7"),
    verifiedCrawlerTraffic(googlebot, "198.51.100.7"),
    verifiedCrawlerTraffic(inspection, "2001:db8:1::7"),
    verifiedCrawlerTraffic(otherGoogle, "192.0.2.7"),
  ]), ["google", "google", null, "google_inspection", "google"]);
  assert.equal(calls.size, 1);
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
    assert.equal(matchesTraffic(kind, "verified_ai"), false);
  }
  for (const [i, [name, kind, url]] of aiFeeds.entries()) {
    const signature = `${chrome}; compatible; ${name}/1.4; +https://example.org/bot`;
    assert.equal(reportedAutomation(signature), true, name);
    assert.equal(await verifiedCrawlerTraffic(signature, `192.0.2.${10 + i}`), kind);
    assert.equal(await verifiedCrawlerTraffic(signature, `192.0.2.${10 + (i + 1) % aiFeeds.length}`), null);
    assert.equal(calls.get(url), 1);
    assert.equal(dashboardTraffic({ agent: signature, traffic: kind }, reportedAutomation), kind);
    assert.equal(dashboardTraffic({ agent: signature }, reportedAutomation), "bot");
    assert.equal(matchesTraffic(kind, "verified_ai"), true);
    assert.equal(matchesTraffic(kind, "automation"), true);
    assert.equal(matchesTraffic(kind), false);
  }
  assert.equal(matchesTraffic("bot", "verified_ai"), false);

  // An expired feed must not continue verifying old ranges after a malformed refresh.
  const gptFeed = aiFeeds[0][2];
  clock += 6 * 60 * 60 * 1000;
  for (const invalid of [
    { ipv4Prefix: "192.0.2.0/33" }, { ipv4Prefix: "0.0.0.0/0" }, { ipv6Prefix: "192.0.2.0/24" },
    { ipv4Prefix: "192.0.2.0/24", ipv6Prefix: "2001:db8::/32" }, { ipv6Prefix: "2001:db8::1%en0/48" },
  ]) {
    feeds.set(gptFeed, [{ ipv4Prefix: "192.0.2.10/32" }, invalid]);
    assert.equal(await verifiedCrawlerTraffic("GPTBot/1.4", "192.0.2.10"), null);
    clock += 5 * 60 * 1000;
  }
  feeds.set(gptFeed, [{ ipv6Prefix: "2001:db8:4::/48" }]);
  assert.equal(await verifiedCrawlerTraffic("GPTBot/1.4", "2001:db8:4::1"), "gptbot");
  assert.equal(await verifiedCrawlerTraffic("GPTBot/1.4", "192.0.2.10"), null);
} finally {
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
}

console.log("PASS: Google, Bing, OpenAI and Perplexity feed verification, link previews, ambiguous claims and cache recovery.");
