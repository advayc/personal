import assert from "node:assert/strict";
import test from "node:test";
import { addressKey } from "../src/lib/visits/adminAuth.ts";
import { captureConnection } from "../src/lib/visits/connectionIp.ts";
import { buildDashboard } from "../src/lib/visits/dashboard.ts";
import { filterHref, readFilters } from "../src/lib/visits/filters.ts";
import { addressNetwork, isPublicAddress, lookupAddress } from "../src/lib/visits/ipAddress.ts";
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
const trafficCounts = (dashboard) => Object.fromEntries(dashboard.trafficLinks.map(({ href, count }) =>
  [new URL(href, "https://example.org").searchParams.get("traffic") ?? "browser", count]));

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

test("the local city block uses the actual IPv4 or IPv6 prefix, including non-byte boundaries", () => {
  assert.equal(addressNetwork("130.15.29.75", 20), "130.15.16.0/20");
  assert.equal(addressNetwork("::ffff:808:808", 24), "8.8.8.0/24");
  assert.equal(addressNetwork("2606:4700:7fff::1111", 38), "2606:4700:7c00::/38");
  assert.equal(addressNetwork("2606:4700:4700::1111", 128), "2606:4700:4700::1111/128");
  assert.equal(addressNetwork("2606:4700:4700::1111", 127), "2606:4700:4700::1110/127");
  assert.equal(addressNetwork("8.8.8.8", 33), null);
  assert.equal(addressNetwork("invalid", 24), null);
});

test("conflicting ASNs never mix one operator with another network's classification", () => {
  const primary = { autonomous_system_number: 64500, autonomous_system_organization: "Example Access" };
  const secondary = { asn: 64501, as_org: "Example Cloud", core_verdict: "hosting", cdn: true };
  assert.deepEqual(networkEvidence(primary, secondary), {
    operator: "Example Access", asn: 64500, source: "DB-IP", type: null, alternateAsn: 64501,
  });
  assert.equal(networkEvidence(null, secondary).type, "Content delivery");
  assert.equal(networkEvidence(primary, { ...secondary, asn: 64500, core_verdict: "business" }).type, "Business");
  assert.equal(networkEvidence(primary, { asn: 0, core_verdict: "business" }).type, null);
  assert.equal(networkEvidence(primary, secondary, true).type, "iCloud Private Relay");
  assert.equal(networkEvidence(null, { asn: 0, core_verdict: "constructor" }), null);
  assert.equal(networkEvidence(null, { asn: 64500, core_verdict: "constructor" }).type, null);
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
  assert.deepEqual(same.reports.business.map(({ label, count }) => [label, count]), [["Example Networks", 1]]);
  assert.equal(report(rows, { business: "Example Networks" }, directory).total, 1);
  assert.ok(!JSON.stringify([filterHref(same.filters), same.trafficLinks, same.active]).includes("8.8.8.8"));
  assert.deepEqual(readFilters({ address: "8.8.8.8", session: "bad", q: ["invalid"], traffic: "constructor", period: "60d" }), {});
  assert.equal(report(rows, { q: "as64500" }, directory).total, 2);
  const ipv6 = report([visit(1, { ip: "2606:4700:4700::1111" }), visit(2, { ip: "2606:4700:4700:0:0:0:0:1111" })],
    { address: addressKey("2606:4700:4700::1111", secret) });
  assert.equal(ipv6.total, 2);
  assert.equal(ipv6.withNetwork, 0);
});

test("business operators and referring companies are independent evidence", () => {
  const rows = [visit(1, { referrer: "jobs.lever.co", referrerPath: "/acme" })];
  const operator = { type: "Business", operator: "Example Networks", asn: 64500 };
  for (const change of [{ operator: null }, { asn: null }, { alternateAsn: 64501 }, { type: "iCloud Private Relay" }, { type: "Shared enterprise gateway" }, { type: "Hosting / cloud" }]) {
    const summary = report(rows, {}, { lookup: () => ({ ...operator, ...change }) });
    assert.equal(summary.reports.business.length, 0);
    assert.equal(summary.reports.organization[0].label, "acme");
  }
});

test("map points cover all matching pages and omit unusable coordinates and non-public IPs", () => {
  const point = { city: "Kingston", region: "ON", country: "CA", captureCoordinates: { latitude: 44.23, longitude: -76.48 } };
  const rows = Array.from({ length: 27 }, (_, i) => visit(i + 1, { ...point, path: i === 0 ? "/writing" : "/" }));
  rows.push(
    visit(28, { ...point, captureCoordinates: { latitude: 44.24, longitude: -76.49 } }),
    visit(29, { ...point, ip: "192.168.0.1" }), visit(30, { ...point, city: null }),
    visit(31, { ...point, captureCoordinates: null }), visit(32, { ...point, country: "ZZ" }),
    visit(33, { ...point, captureCoordinates: { latitude: 0, longitude: 0 } }),
    visit(34, { ...point, traffic: "preview" }),
    visit(35, { ...point, city: "Toronto", captureCoordinates: { latitude: 43.65, longitude: -79.38 } }),
  );
  assert.equal(report(rows).placePoints, null);
  assert.equal(report(rows, { section: "companies" }).placePoints, null);
  assert.deepEqual(readFilters({ section: "invalid" }), {});
  const map = report(rows, { section: "places" });
  assert.equal(map.active.length, 0);
  assert.equal(views(map).length, 25);
  assert.equal(map.total, 34);
  assert.deepEqual(map.placePoints, [
    ["Kingston, ON, Canada", 44.23, -76.48, 27], ["Kingston, ON, Canada", 44.24, -76.49, 1], ["Toronto, ON, Canada", 43.65, -79.38, 1],
  ]);
  const more = new URL(map.older, "https://example.org");
  assert.equal(more.searchParams.get("section"), "places");
  assert.deepEqual(report(rows, map.filters, null, more.searchParams.get("after")).placePoints, map.placePoints);
  assert.deepEqual(report(rows, { place: map.placePoints[0][0] }).placePoints, map.placePoints.slice(0, 2));
  assert.deepEqual(report(rows, { page: "/writing" }).placePoints, [["Kingston, ON, Canada", 44.23, -76.48, 1]]);
  assert.deepEqual(report(rows, { section: "places", traffic: "automation" }).placePoints, [["Kingston, ON, Canada", 44.23, -76.48, 1]]);
});

test("local city maps enrich public IPs once, keep original evidence, and filter on the selected source", () => {
  const calls = [];
  const city = { country: "CA", region: "Ontario", city: "Kingston", coordinates: { latitude: 44.2, longitude: -76.4 } };
  const directory = { edition: "2026-12-01", lookup(ip) { calls.push(ip); return city; } };
  const rows = [visit(3, { ip: "127.0.0.1" }), visit(2, { ip: "::ffff:808:808" }),
    visit(1, { city: "Boston", region: "MA", country: "US", captureCoordinates: { latitude: 42.35, longitude: -71.06 } })];
  const saved = buildDashboard(rows, { section: "places" }, now, null, null, secret, directory);
  assert.deepEqual(calls, []);
  assert.deepEqual(saved.placePoints, [["Boston, MA, United States", 42.35, -71.06, 1]]);
  const filters = readFilters({ geo: "dbip", place: "Kingston, Ontario, Canada" });
  const local = buildDashboard(rows, filters, now, null, null, secret, directory);
  assert.deepEqual(calls, ["8.8.8.8"]);
  assert.deepEqual(local.placePoints, [[filters.place, 44.2, -76.4, 2]]);
  assert.equal(local.cityEdition, directory.edition);
  assert.equal(local.reports.place.find((row) => row.active).icon, "CA");
  assert.equal(local.active.find((chip) => chip.key === "geo").clear, "/admin");
  const detail = views(local)[1];
  assert.deepEqual(detail.localEstimate, city);
  assert.equal(detail.city, "Boston");
  assert.equal(detail.country, "US");
  assert.equal(detail.place, filters.place);
  assert.equal(detail.placeCountry, "CA");
  assert.deepEqual(buildDashboard(rows, { geo: "dbip" }, now, null, null, secret).placePoints, []);
  assert.deepEqual(readFilters({ geo: "unknown" }), {});
});

test("a city without a recorded region stays separate when following a map filter", () => {
  const full = visit(1, { city: "Kingston", region: "ON", country: "CA" });
  const partial = visit(2, { city: "Kingston", country: "CA" });
  const filter = { place: "Kingston, Canada" };
  assert.deepEqual(views(report([full, partial], filter)).map((row) => row.id), [partial.id]);
  assert.deepEqual(views(report([full], filter)).map((row) => row.id), [full.id]);
  const older = { ...partial, at: now - 86_400_001, sessionId: otherTab };
  assert.equal(report([older, full], { ...filter, period: "24h", session: tab }).total, 0);
  const address = addressKey(full.ip, secret);
  assert.equal(report([full], { ...filter, address }).total, 1);
  assert.equal(report([full, { ...partial, ip: "1.1.1.1" }], { ...filter, address }).total, 0);
});

test("time and tab filters limit lookups while retaining full journeys and address counts", () => {
  const networkCalls = [], cityCalls = [];
  const networks = { lookup(ip) { networkCalls.push(ip); return { asn: 64500 }; } };
  const cities = { lookup(ip) { cityCalls.push(ip); return { city: "Toronto", country: "CA" }; } };
  const rows = [
    visit(1, { at: now - 86_400_002, sequence: 1, ip: "1.1.1.1", referrer: "github.com" }),
    visit(2, { at: now - 86_400_001, sessionId: otherTab, ip: "::ffff:808:808" }),
    visit(3, { at: now - 86_400_000, sequence: 3, path: "/writing", navigation: "spa" }),
    visit(4, { sessionId: otherTab, ip: "9.9.9.9" }),
    visit(5, { sequence: 2, path: "/projects", navigation: "spa", ip: "::ffff:8.8.8.8" }),
    visit(6, { traffic: "bot" }),
  ];
  const filters = readFilters({ period: "24h", session: tab, geo: "dbip", q: "AS64500", page: "/writing" });
  const summary = buildDashboard(rows.reverse(), filters, now, null, networks, secret, cities);
  assert.deepEqual(networkCalls, ["8.8.8.8"]);
  assert.deepEqual(cityCalls, ["8.8.8.8"]);
  assert.deepEqual(summary.reports.page.map((row) => row.label), ["/projects", "/writing"]);
  const [view] = views(summary);
  assert.equal(view.addressViews, 4);
  assert.equal(view.sourceKey, "github");
  assert.equal(view.position, 3);
  assert.deepEqual(view.journey.paths, ["/", "/projects", "/writing"]);
});

test("traffic filters skip unrelated lookups but keep all tab history, address views and traffic counts", () => {
  const networkCalls = [], cityCalls = [];
  const networks = { lookup(ip) { networkCalls.push(ip); return null; } };
  const cities = { lookup(ip) { cityCalls.push(ip); return null; } };
  const rows = [
    visit(1, { at: now - 86_400_001, path: "/archive" }),
    visit(2, { at: now - 86_400_000, referrer: "github.com", ip: "1.1.1.1" }),
    visit(3, { traffic: "interaction", navigation: "spa", path: "/writing" }),
    visit(4, { navigation: "spa", path: "/projects", ip: "::ffff:808:808" }),
    visit(5, { traffic: "preview", ip: "9.9.9.9" }),
    visit(6, { traffic: "gptbot" }),
    visit(7, { traffic: "unconfirmed", ip: null }),
  ];
  const filters = { period: "24h", traffic: "interaction", geo: "dbip" };
  const summary = buildDashboard(rows.reverse(), filters, now, null, networks, secret, cities);
  assert.deepEqual(networkCalls, ["8.8.8.8"]);
  assert.deepEqual(cityCalls, ["8.8.8.8"]);
  assert.deepEqual(trafficCounts(summary), { browser: 3, interaction: 1, automation: 2, preview: 1, verified_ai: 1, unknown: 1, all: 6 });
  const [view] = views(summary);
  assert.equal(view.addressViews, 4);
  assert.equal(view.sourceKey, "github");
  assert.equal(view.position, 3);
  assert.deepEqual(view.journey.paths, ["/archive", "/", "/writing", "/projects"]);
});

test("the same IP filter limits lookups while preserving journeys across addresses and traffic totals", () => {
  const networkCalls = [], cityCalls = [];
  const networks = { lookup(ip) { networkCalls.push(ip); return { asn: 64500 }; } };
  const cities = { lookup(ip) { cityCalls.push(ip); return { city: "Toronto", country: "CA" }; } };
  const rows = [
    visit(1, { at: now - 86_400_001, sessionId: otherTab }),
    visit(2, { at: now - 86_400_000, ip: "1.1.1.1", referrer: "github.com" }),
    visit(3, { navigation: "spa", path: "/writing", ip: "::ffff:808:808", traffic: "interaction" }),
    visit(4, { navigation: "spa", path: "/projects", ip: "9.9.9.9" }),
    visit(5, { navigation: "spa", path: "/systems" }),
    visit(6, { traffic: "preview" }),
    visit(7, { traffic: "gptbot", ip: "1.1.1.1" }),
    visit(8, { traffic: "unconfirmed", ip: null }),
  ].reverse();
  const filters = { address: addressKey("8.8.8.8", secret), period: "24h", geo: "dbip" };
  const summary = buildDashboard(rows, { ...filters, traffic: "interaction" }, now, null, networks, secret, cities);
  assert.deepEqual(networkCalls, ["8.8.8.8"]);
  assert.deepEqual(cityCalls, ["8.8.8.8"]);
  assert.deepEqual(trafficCounts(summary), { browser: 2, interaction: 1, automation: 1, preview: 1, verified_ai: 0, unknown: 0, all: 3 });
  assert.equal(summary.total, 1);
  const [view] = views(summary);
  assert.equal(view.address, filters.address);
  assert.equal(view.addressViews, 4);
  assert.equal(view.sourceKey, "github");
  assert.equal(view.position, 2);
  assert.deepEqual(view.journey.paths, ["/", "/writing", "/projects", "/systems"]);

  const details = buildDashboard(rows, { ...filters, q: "AS64500", page: "/writing" }, now, null, networks, secret, cities);
  assert.deepEqual(networkCalls, ["8.8.8.8", "8.8.8.8"]);
  assert.deepEqual(cityCalls, ["8.8.8.8", "8.8.8.8"]);
  assert.deepEqual(views(details).map((v) => v.id), [uuid(3)]);
  assert.deepEqual(details.reports.page.map((row) => row.label), ["/systems", "/writing"]);
  assert.equal(trafficCounts(details).all, 1);
});

test("the same IP filter skips lookups for stale keys, private IPs and matches outside the selected traffic", () => {
  const directory = { lookup: (ip) => assert.fail(`unexpected lookup for ${ip}`) };
  const rows = [visit(3, { ip: "invalid" }), visit(2, { traffic: "preview" }), visit(1, { ip: "10.0.0.1" })];
  const same = (address) => buildDashboard(rows, { address, geo: "dbip" }, now, null, directory, secret, directory);
  const stale = addressKey("8.8.8.8", "cd".repeat(32));
  assert.equal(trafficCounts(same(stale)).all, 0);
  const preview = same(addressKey("8.8.8.8", secret));
  assert.equal(preview.total, 0);
  assert.equal(trafficCounts(preview).preview, 1);
  assert.deepEqual(views(same(addressKey("10.0.0.1", secret))).map((v) => v.ip), ["10.0.0.1"]);
});

test("address, search and breakdown filters still scope traffic counts across cohorts", () => {
  const rows = [
    visit(1, { path: "/writing" }),
    visit(2, { path: "/writing", traffic: "preview" }),
    visit(3, { traffic: "preview", ip: "1.1.1.1" }),
    visit(4, { traffic: "gptbot", ip: "1.1.1.1" }),
  ];
  const networks = { lookup: (ip) => ({ operator: ip === "8.8.8.8" ? "Example" : "Other" }) };
  for (const filter of [{ address: addressKey("8.8.8.8", secret) }, { q: "example" }, { page: "/writing" }]) {
    const summary = report(rows, { traffic: "preview", ...filter }, networks);
    assert.deepEqual(views(summary).map((v) => v.id), [uuid(2)]);
    assert.deepEqual(trafficCounts(summary), { browser: 1, interaction: 0, automation: 1, preview: 1, verified_ai: 0, unknown: 0, all: 2 });
    if (filter.page) assert.deepEqual(summary.reports.page.map((row) => row.label), ["/", "/writing"]);
  }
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

test("a delayed page change or reload cannot reorder a tab or steal another arrival", () => {
  const rows = [
    visit(1, { sequence: 1, refTag: "first" }),
    visit(2, { sequence: 3, path: "/projects", navigation: "spa", internal: true, documentViewId: uuid(1) }),
    visit(3, { sequence: 5, path: "/projects", refTag: "second" }),
    visit(4, { sequence: 4, path: "/projects", navigation: "reload" }),
    visit(5, { sequence: 2, path: "/writing", navigation: "spa", internal: true, documentViewId: uuid(1) }),
    visit(6, { sequence: 6, path: "/systems", navigation: "spa", internal: true, documentViewId: uuid(3) }),
  ];
  const summary = report(rows);
  assert.equal(summary.arrivals, 2);
  assert.deepEqual(views(summary).map((v) => [v.position, v.ref]), [
    [6, "second"], [2, "first"], [4, "first"], [5, "second"], [3, "first"], [1, "first"],
  ]);
  const [detail] = views(report(rows, { ref: "first", page: "/writing" }));
  assert.deepEqual(detail.journey.paths, ["/", "/writing", "/projects", "/projects", "/projects", "/systems"]);
});

test("duplicated tab counters and older rows keep document links and avoid unrelated referrals", () => {
  for (const sequence of [1, undefined, -1]) {
    const summary = report([
      visit(1, { sequence: 3, refTag: "first" }),
      visit(2, { sequence: 1, refTag: "second" }),
      visit(3, { sequence, path: "/writing", navigation: "spa", documentViewId: uuid(1), internal: true }),
      visit(4, { sequence: 4, path: "/systems", internal: true, previousPath: "/projects" }),
    ]);
    assert.deepEqual(views(summary).map((v) => v.ref), [null, "first", "second", "first"]);
  }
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

test("recent address links follow the page while counts include other pages and traffic", () => {
  const rows = [
    visit(1, { ip: null }), visit(2, { ip: "invalid" }), visit(3, { ip: "10.0.0.1" }),
    visit(4, { ip: "::ffff:808:808" }), visit(5),
    ...Array.from({ length: 24 }, (_, i) => visit(i + 6, { ip: `1.1.1.${i + 1}` })),
    visit(30), visit(31, { traffic: "preview" }),
  ];
  const first = report(rows);
  const address = addressKey("8.8.8.8", secret);
  assert.equal(views(first)[0].address, address);
  const after = new URL(first.older, "https://example.org").searchParams.get("after");
  const second = report(rows, {}, null, after);
  assert.deepEqual(views(second).map((v) => [v.address, v.addressViews]), [
    [address, 4], [address, 4], [addressKey("10.0.0.1", secret), 1], [null, 0], [null, 0],
  ]);
  assert.equal(second.older, null);
  const empty = report(rows, {}, null, uuid(1));
  assert.equal(empty.total, 30);
  assert.deepEqual(empty.days, []);
  assert.deepEqual(views(report(rows, { address, traffic: "all" })).map((v) => v.id), [31, 30, 5, 4].map(uuid));

  const otherSecret = "cd".repeat(32);
  const other = buildDashboard(rows.slice().reverse(), {}, now, after, null, otherSecret);
  assert.equal(views(other)[0].address, addressKey("8.8.8.8", otherSecret));
});

test("Toronto reports include the full local day across both clock changes", () => {
  for (const [midnight, nextMidnight] of [
    ["2026-03-08T05:00:00Z", "2026-03-09T04:00:00Z"],
    ["2026-11-01T04:00:00Z", "2026-11-02T05:00:00Z"],
  ]) {
    const start = Date.parse(midnight);
    const end = Date.parse(nextMidnight);
    const records = [end - 1, start + 2 * 3_600_000, start, start - 1].map((at, i) => visit(i, { at }));
    const data = buildDashboard(records, { period: "7d" }, end - 1, null, null, secret);
    assert.equal(data.today, 3);
    assert.deepEqual(data.days.map(day => [day.label, day.visits.length]), [["today", 3], ["yesterday", 1]]);
  }
});
