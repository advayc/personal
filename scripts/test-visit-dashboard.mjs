import assert from "node:assert/strict";
import test from "node:test";
import { addressKey } from "../src/lib/visits/adminAuth.ts";
import { captureConnection } from "../src/lib/visits/connectionIp.ts";
import { buildDashboard } from "../src/lib/visits/dashboard.ts";
import { filterHref, readFilters } from "../src/lib/visits/filters.ts";
import { isPublicAddress, lookupAddress } from "../src/lib/visits/ipAddress.ts";
import { networkEvidence } from "../src/lib/visits/networkDirectory.ts";
import { compileRelayDirectory, matchesRelay } from "../src/lib/visits/relayDirectory.ts";
import { landingCampaignEvidence, landingReferrerEvidence, navigationKind } from "../src/lib/visits/shared.ts";
import { referringOrganization } from "../src/lib/visits/source.ts";

const now = Date.parse("2026-12-11T16:00:00Z");
const secret = "ab".repeat(32);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const tab = uuid(100), otherTab = uuid(101);
const visit = (n, fields = {}) => ({
  id: uuid(n), at: now - (100 - n) * 1000, path: "/", traffic: "browser", navigation: "navigate",
  sessionId: tab, ip: "8.8.8.8", city: null, region: null, country: null, referrer: null, ...fields,
});
// Fixtures read chronologically. The store supplies the dashboard with newest records first.
const report = (rows, filters = {}, directory = null, after = null) =>
  buildDashboard(rows.slice().reverse(), readFilters(filters), now, after, directory, secret);
const views = (dashboard) => dashboard.days.flatMap((day) => day.visits);

test("only a trusted public Vercel address allows location and proxy evidence", () => {
  const capture = (headers, vercel = true) => captureConnection((key) => headers[key], "::ffff:127.0.0.1", vercel);
  const headers = {
    "x-vercel-forwarded-for": " 2606:4700:4700:0:0:0:0:1111 ", "x-forwarded-for": "8.8.8.8",
    "x-real-ip": "::ffff:808:808", "x-vercel-ip-city": "Montr%C3%A9al", "x-vercel-ip-country": "CA",
    "x-vercel-waf-source": "vpn, abuse, vpn, res-proxy, unknown",
  };
  const trusted = capture(headers);
  assert.equal(trusted.ip, "2606:4700:4700::1111");
  assert.equal(trusted.ipHeader, "x-vercel-forwarded-for");
  assert.equal(trusted.city, "Montréal");
  assert.deepEqual(trusted.proxyFlags, ["vpn", "res-proxy"]);
  const fallback = { ...headers, "x-vercel-forwarded-for": undefined };
  assert.equal(capture(fallback).ip, "8.8.8.8");
  assert.equal(capture(fallback).ipHeader, "x-forwarded-for");
  for (const bad of [
    { ...fallback, "x-real-ip": "8.8.4.4" }, { ...fallback, "x-real-ip": undefined },
    { ...headers, "x-vercel-forwarded-for": "8.8.8.8, 8.8.4.4" }, { ...headers, "x-vercel-forwarded-for": ["8.8.8.8"] },
  ]) {
    assert.equal(capture(bad).ip, null);
    assert.equal(capture(bad).city, null);
  }
  const local = capture(headers, false);
  assert.equal(local.ipSource, "socket");
  assert.equal(local.ip, "127.0.0.1");
  for (const connection of [local, capture({ ...headers, "x-vercel-forwarded-for": "::ffff:10.0.0.1" })]) {
    assert.equal(connection.country, null);
    assert.equal(connection.proxyFlags, undefined);
  }
  for (const value of ["::1", "::ffff:c0a8:1", "100.64.0.1", "2001:db8::1", "fc00::1", "198.18.0.1"]) {
    assert.equal(isPublicAddress(lookupAddress(value)), false, value);
  }
  for (const value of ["fe80::1%en0", "localhost", "8.8.8.8:443", "[::1]"]) assert.equal(lookupAddress(value), null);
});

test("conflicting ASNs never mix one operator with another network's classification", () => {
  const primary = { autonomous_system_number: 64500, autonomous_system_organization: "Example Access" };
  const secondary = { asn: 64501, as_org: "Example Cloud", core_verdict: "hosting", cdn: true };
  assert.deepEqual(networkEvidence(primary, secondary), {
    operator: "Example Access", asn: 64500, source: "DB-IP", type: null, alternateAsn: 64501,
  });
  assert.equal(networkEvidence(null, secondary).type, "Content delivery");
  assert.equal(networkEvidence(primary, { ...secondary, asn: 64500, core_verdict: "business" }).type, "Business");
  assert.equal(networkEvidence(primary, secondary, true).type, "iCloud Private Relay");
  assert.equal(networkEvidence(null, { asn: 0, core_verdict: "constructor" }), null);
  assert.equal(networkEvidence(null, { ...secondary, as_org: "misleading\u202ename" }).operator, null);
});

test("relay CSV merges adjacent ranges, keeps gaps and compares all 128 IPv6 bits", () => {
  const csv = [
    "# sample", "192.0.2.8/31,CA,ON,Sample", "192.0.2.2/31,US,,", "192.0.2.0/31,CA,,",
    "2001:db8:1::4/126,CA,,", "2001:db8::fffe/127,US,,",
  ].join("\r\n");
  const directory = compileRelayDirectory(csv);
  assert.equal(directory.ipv4.length, 2);
  assert.ok(!JSON.stringify(directory).includes("Sample"));
  for (const ip of ["192.0.2.0", "192.0.2.3", "192.0.2.9", "2001:db8::ffff", "2001:db8:1::4", "2001:db8:1::7"]) {
    assert.equal(matchesRelay(ip, directory), true, ip);
  }
  for (const ip of ["192.0.1.255", "192.0.2.4", "192.0.2.10", "2001:db8::fffd", "2001:db8:1::3", "2001:db8:1::8"]) {
    assert.equal(matchesRelay(ip, directory), false, ip);
  }
  for (const invalid of ["192.0.2.0/24,CA,,", csv + "\n192.0.2.1/30,CA,,", csv + "\n::/0,CA,,"]) {
    assert.throws(() => compileRelayDirectory(invalid));
  }
});

test("company clues require a public board or profile and discard application details", () => {
  const evidence = (url) => landingReferrerEvidence(url, "www.advay.ca");
  for (const host of ["job-boards.greenhouse.io", "jobs.eu.lever.co", "jobs.ashbyhq.com", "jobs.smartrecruiters.com"]) {
    const data = evidence(`https://${host}/Acme-Labs/123/apply?token=private#notes`);
    assert.deepEqual(data, { referrer: host, referrerPath: "/Acme-Labs" });
    assert.deepEqual(referringOrganization(data), { label: "Acme-Labs", via: "Job board" });
  }
  assert.equal(referringOrganization(evidence("https://acme.wd5.myworkdayjobs.com/en-US/secret")).label, "acme");
  assert.equal(referringOrganization(evidence("https://www.linkedin.com/company/acme/")).label, "acme");
  for (const url of ["https://jobs.lever.co/apply/123", "https://jobs.lever.co.example.org/acme",
    "https://jobs.ashbyhq.com/%2Fsecret/jobs", "https://www.linkedin.com/in/person", "https://www.wd3.myworkdayjobs.com/"]) {
    assert.equal(referringOrganization(evidence(url)), null, url);
  }
  const campaign = (query) => landingCampaignEvidence(new URLSearchParams(query));
  assert.deepEqual(campaign("utm_campaign=Fall_26&utm_source=one&utm_source=two&ref=acme&li_fat_id=secret"), {
    utmCampaign: "Fall_26", utmSource: null, utmMedium: null, refTag: "acme", clickMarker: "li_fat_id",
  });
  for (const value of ["a&utm_campaign=b", "person%40example.com", "a".repeat(41)]) {
    assert.equal(campaign("utm_campaign=" + value).utmCampaign, undefined);
  }
  assert.equal(campaign("gbraid=private&twclid=other").clickMarker, null);
  assert.equal(navigationKind("constructor"), null);
});

test("one lookup per canonical public IP, opaque IP filters and independent tabs", () => {
  const calls = [];
  const directory = { lookup(ip) {
    calls.push(ip);
    return { asn: 64500, operator: "Example Networks", type: "Business", source: "DB-IP" };
  } };
  const rows = [visit(1, { referrer: "github.com" }), visit(2, { sessionId: otherTab, ip: "::ffff:808:808", proxyFlags: ["vpn"] }),
    visit(3, { ip: "10.0.0.1" }), visit(4, { ip: "invalid" })];
  const summary = report(rows, {}, directory);
  assert.deepEqual(calls, ["8.8.8.8"]);
  assert.equal(summary.withNetwork, 2);
  assert.equal(summary.publicIps, 2);
  const address = addressKey("8.8.8.8", secret);
  assert.notEqual(address, addressKey("8.8.8.8", "cd".repeat(32)));
  const same = report(rows, { address }, directory);
  assert.equal(same.sessions, 2);
  assert.equal(same.arrivals, 2);
  assert.deepEqual(views(same).map((v) => [v.ip, v.addressViews, v.type, v.sourceKey]), [
    ["8.8.8.8", 2, "VPN", "unknown"], ["8.8.8.8", 2, "Business", "github"],
  ]);
  assert.equal(same.reports.organization.length, 0);
  assert.ok(!JSON.stringify([filterHref(same.filters), same.trafficLinks, same.active]).includes("8.8.8.8"));
  assert.deepEqual(readFilters({ address: "8.8.8.8", session: "bad", q: ["invalid"], traffic: "constructor", period: "60d" }), {});
  assert.equal(report(rows, { q: "as64500" }, directory).total, 2);
  const ipv6 = report([visit(1, { ip: "2606:4700:4700::1111" }), visit(2, { ip: "2606:4700:4700:0:0:0:0:1111" })],
    { address: addressKey("2606:4700:4700::1111", secret) });
  assert.equal(ipv6.total, 2);
  assert.equal(ipv6.withNetwork, 0);
});

test("arrival attribution precedes date, page, traffic, campaign and organization filters", () => {
  const rows = [
    visit(1, { at: now - 86_401_000, referrer: "jobs.lever.co", referrerPath: "/acme", refTag: "resume", utmCampaign: "autumn" }),
    visit(2, { at: now - 86_399_000, path: "/projects", navigation: "spa", internal: true, traffic: "interaction" }),
    visit(3, { at: now - 86_398_000, path: "/projects", navigation: "reload", referrer: "github.com" }),
  ];
  const summary = report(rows);
  assert.equal(summary.arrivals, 1);
  assert.equal(summary.total, 3);
  assert.equal(summary.reports.ref[0].arrivals, 1);
  assert.equal(summary.reports.ref[0].count, 3);
  const subset = report(rows, { period: "24h", traffic: "interaction", page: "/projects", organization: "acme", q: "RESUME", campaign: "autumn" });
  assert.equal(subset.total, 1);
  assert.equal(subset.arrivals, 1);
  assert.equal(views(subset)[0].landing, "/");
  assert.equal(views(subset)[0].sourceKey, "lever");
  assert.deepEqual(views(subset)[0].journey.paths, ["/", "/projects", "/projects"]);
});

test("document anchors survive a delayed landing POST and two arrivals at the same URL", () => {
  const rows = [
    visit(1, { path: "/projects", navigation: "spa", internal: true, documentViewId: uuid(2) }),
    visit(2, { referrer: "github.com" }), visit(3, { referrer: "www.linkedin.com" }),
    visit(4, { navigation: "restore", documentViewId: uuid(2) }),
    visit(5, { navigation: "restore", documentViewId: uuid(3) }),
    visit(6, { navigation: "back_forward" }),
    visit(7, { sessionId: otherTab, referrer: "google.ca" }),
    visit(8, { sessionId: otherTab, navigation: "restore", documentViewId: uuid(2) }),
    visit(9, { sessionId: null, navigation: "spa", documentViewId: uuid(2) }),
    visit(10, { navigation: "restore", documentViewId: uuid(999) }),
  ];
  const summary = report(rows);
  assert.equal(summary.arrivals, 3);
  assert.deepEqual(views(summary).reverse().map((v) => v.entry?.sourceKey ?? null),
    ["github", "github", "linkedin", "github", "linkedin", null, "google", null, null, null]);
});

test("a delayed reload still anchors the next page in that document", () => {
  const summary = report([
    visit(1, { referrer: "github.com" }),
    visit(2, { path: "/projects", navigation: "spa", internal: true, documentViewId: uuid(3) }),
    visit(3, { navigation: "reload" }),
  ]);
  assert.deepEqual(views(summary).map((v) => v.sourceKey), ["github", "github", "github"]);
  assert.equal(summary.arrivals, 1);
});

test("pagination retains filters and totals, bounds journeys, and isolates automation and missing signals", () => {
  const rows = Array.from({ length: 28 }, (_, i) => visit(i + 1, { path: "/projects/example-" + i, navigation: i ? "spa" : "navigate" }));
  rows.push(visit(29, { traffic: "preview" }), visit(30, { traffic: "chatgpt_user" }), visit(31, { traffic: "unconfirmed" }));
  const first = report(rows, { period: "7d" });
  assert.equal(first.total, 28);
  assert.equal(first.reports.page.length, 6);
  assert.equal(views(first).length, 25);
  assert.equal(views(first)[0].journey.paths.length, 7);
  const next = new URL(first.older, "https://example.org");
  assert.equal(next.searchParams.get("period"), "7d");
  const last = report(rows, { period: "7d" }, null, next.searchParams.get("after"));
  assert.equal(last.older, null);
  assert.equal(last.newest, "/admin?period=7d");
  assert.deepEqual([...views(first), ...views(last)].map((v) => v.id), rows.slice(0, 28).reverse().map((v) => v.id));
  const automation = report(rows, { traffic: "automation" });
  assert.equal(automation.total, 2);
  assert.equal(automation.sessions, 0);
  assert.equal(automation.arrivals, 0);
  assert.equal(report(rows, { traffic: "verified_ai" }).total, 1);
  assert.equal(report(rows, { traffic: "unknown" }).total, 1);
});
