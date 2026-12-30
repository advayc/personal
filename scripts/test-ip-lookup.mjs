import assert from "node:assert/strict";
import { Resolver } from "node:dns/promises";
import { lookupIp } from "../src/lib/visits/ipLookup.ts";

const publicIp = "142.112.0.1";
const torUrl = "https://check.torproject.org/torbulkexitlist";
const paths = {
  tor: 0,
  ripe: 0,
  maxmind: 0,
};
let upstreamStatus = 200;
let entities = [
  { roles: ["technical"], vcardArray: ["vcard", [["kind", {}, "text", "individual"], ["fn", {}, "text", "Example Contact"]]] },
  { roles: ["registrant"], vcardArray: ["vcard", [["org", {}, "text", "Example Network"]]] },
];
let startAddress = "142.112.0.0";
let candidates = [
  { country: "US", city: "Unrelated", resources: ["8.8.0.0/16"], latitude: 37.75, longitude: -97.82, covered_percentage: 100 },
  { country: "CA", city: "Broad", resources: ["142.112.0.0/12"], latitude: 45, longitude: -79, covered_percentage: 100 },
  { country: "CA", city: "Toronto", resources: ["142.112.0.0/20"], latitude: 43.7, longitude: -79.4, covered_percentage: 100 },
];
const originalFetch = globalThis.fetch;
const originalReverse = Resolver.prototype.reverse;
const originalResolve4 = Resolver.prototype.resolve4;
const reverseLookups = [];
const requests = [];
Resolver.prototype.reverse = async ip => {
  reverseLookups.push(ip);
  return ["example.org"];
};
Resolver.prototype.resolve4 = async () => [publicIp];
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  requests.push(url);
  if (url.href === torUrl) {
    paths.tor++;
    assert.equal(options.redirect, "error");
    return new Response(`# bulk list\n${publicIp}\n`);
  }
  if (url.hostname === "geolite.info" || url.hostname === "geoip.maxmind.com") {
    paths.maxmind++;
    assert.equal(url.pathname, `/geoip/v2.1/city/${publicIp}`);
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers.authorization, `Basic ${Buffer.from("12345:fake-test-key").toString("base64")}`);
    if (upstreamStatus !== 200) return new Response(null, { status: upstreamStatus });
    return Response.json({
      country: { iso_code: "CA" },
      city: { names: { en: "Toronto" } },
      subdivisions: [{ names: { en: "Ontario" } }],
      location: { latitude: 43.7, longitude: -79.4, accuracy_radius: 20, time_zone: "America/Toronto" },
      traits: { ip_address: publicIp, network: "142.112.0.0/20" },
    });
  }
  if (url.hostname === "data.iana.org") return Response.json({ services: [[["142.0.0.0/8"], ["https://rdap.arin.net/registry/"]]] });
  if (url.hostname === "rdap.arin.net") return Response.json({
    objectClassName: "ip network", name: "TEST-EXAMPLE", country: "US", startAddress, endAddress: "142.127.255.255", entities,
  });
  if (url.pathname.includes("maxmind-geo-lite")) {
    paths.ripe++;
    return Response.json({ status: "ok", data: { located_resources: [{ locations: candidates }], result_time: "2026-11-23T12:00:00" } });
  }
  if (url.pathname.includes("prefix-overview")) return Response.json({
    status: "ok", data: { announced: true, resource: "142.112.0.0/12", asns: [] },
  });
  assert.fail(`Unexpected lookup URL ${url}`);
};

const settings = ["MAXMIND_ACCOUNT_ID", "MAXMIND_LICENSE_KEY", "MAXMIND_CITY_SERVICE"];
const originalSettings = settings.map((key) => process.env[key]);
try {
  settings.forEach((key) => delete process.env[key]);
  assert.equal((await lookupIp("127.0.0.1")).public, false);
  assert.deepEqual(requests, []);
  assert.deepEqual(reverseLookups, []);

  const result = await lookupIp(publicIp);
  assert.equal(result.location.source, "ripestat");
  assert.equal(result.location.city, "Toronto");
  assert.equal(result.location.network, "142.112.0.0/20");
  assert.equal(result.location.accuracyRadiusKm, null);
  assert.equal(result.location.region, null);
  assert.equal(result.torExit, true);
  assert.deepEqual(result.routing, { prefix: "142.112.0.0/12", origins: [] });
  assert.deepEqual(reverseLookups, [publicIp]);
  assert.deepEqual(result.reverseDns, { name: "example.org", confirmed: true });
  assert.equal(result.registration.country, "US");
  assert.equal(result.registration.organization, "Example Network");

  candidates.push({ ...candidates[2], city: "Conflicting" });
  const uncertain = await lookupIp(publicIp);
  assert.equal(uncertain.location.country, "CA");
  assert.equal(uncertain.location.city, null);
  assert.equal(uncertain.location.coordinates, null);
  assert.equal(paths.tor, 1);

  process.env.MAXMIND_ACCOUNT_ID = "12345";
  process.env.MAXMIND_LICENSE_KEY = "fake-test-key";
  const direct = await lookupIp(publicIp);
  assert.equal(direct.location.source, "maxmind-geolite");
  assert.equal(direct.location.region, "Ontario");
  assert.equal(direct.location.accuracyRadiusKm, 20);
  assert.equal(direct.location.timeZone, "America/Toronto");
  assert.deepEqual(direct.location.coordinates, { latitude: 43.7, longitude: -79.4 });
  assert.deepEqual(paths, { tor: 1, ripe: 2, maxmind: 1 });

  process.env.MAXMIND_CITY_SERVICE = "geoip";
  const paid = await lookupIp(publicIp);
  assert.equal(paid.location.source, "maxmind-geoip");
  assert.deepEqual(requests.filter(url => url.pathname.includes("/city/")).map(url => url.origin),
    ["https://geolite.info", "https://geoip.maxmind.com"]);

  candidates = [{ ...candidates[2], city: "" }];
  upstreamStatus = 503;
  const fallback = await lookupIp(publicIp);
  assert.equal(fallback.location.source, "ripestat");
  assert.equal(fallback.location.coordinates, null);
  assert.deepEqual(fallback.unavailable, ["maxmind"]);
  assert.equal(paths.tor, 1);
  const base = { ...candidates[0], city: "Example", accuracy_radius: 25 };
  candidates = [{ ...base, latitude: 0, longitude: 0 }];
  const placeholder = await lookupIp(publicIp);
  assert.equal(placeholder.location.coordinates, null);
  assert.equal(placeholder.location.accuracyRadiusKm, null);
  candidates = [base, { ...base, longitude: -73.4 }];
  assert.equal((await lookupIp(publicIp)).location.coordinates, null);
  candidates = [base, { ...base, country: "US" }];
  assert.equal((await lookupIp(publicIp)).location, null);
  candidates = [{ ...base, country: "ZZ" }];
  assert.equal((await lookupIp(publicIp)).location, null);
  entities.push({ roles: ["registrant"], vcardArray: ["vcard", [["kind", {}, "text", "org"], ["fn", {}, "text", "Another Network"]]] });
  assert.equal((await lookupIp(publicIp)).registration.organization, null);
  entities = [entities[0]];
  assert.equal((await lookupIp(publicIp)).registration.organization, null);
  startAddress = "142.113.0.0";
  assert.equal((await lookupIp(publicIp)).registration, null);
  for (const url of requests.filter(url => url.pathname.includes("/data/"))) {
    assert.equal(url.origin, "https://stat.ripe.net");
    assert.equal(url.searchParams.get("resource"), publicIp);
  }
} finally {
  globalThis.fetch = originalFetch;
  Resolver.prototype.reverse = originalReverse;
  Resolver.prototype.resolve4 = originalResolve4;
  settings.forEach((key, index) => {
    const value = originalSettings[index];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
}

console.log("PASS: IP-specific location, ambiguity handling, optional GeoLite/GeoIP City, fallback, registration country and cached Tor list.");
