import { Resolver } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { blockList, familyOf, isPublicAddress, lookupAddress, type Family } from "./ipAddress.ts";

export { isPublicAddress, lookupAddress } from "./ipAddress.ts";

const TIMEOUT_MS = 6_000;
const RIPESTAT = "https://stat.ripe.net/data";
const BOOTSTRAP_MS = 24 * 60 * 60 * 1000;
const TOR_LIST = "https://check.torproject.org/torbulkexitlist";

export type LookupSource = "location" | "maxmind" | "routing" | "registration" | "reverseDns" | "torExit";
export interface IpLocation {
  source: "ripestat" | "maxmind-geolite" | "maxmind-geoip" | "dbip";
  country: string;
  region: string | null;
  city: string | null;
  timeZone: string | null;
  coordinates: { latitude: number; longitude: number } | null;
  accuracyRadiusKm: number | null;
  network: string | null;
  /** Share of the requested IP space covered by the result, when supplied. */
  coveragePercent: number | null;
  dataAsOf: string | null;
  /** Optional network fields from the same address-validated City Plus response. */
  traits?: {
    organization: string | null; isp: string | null; domain: string | null;
    connection: string | null; flags: string[];
  };
}

export interface IpLookupResult {
  ip: string;
  checkedAt: number;
  /** False for private, local, documentation and other special-purpose addresses. They have no public records. */
  public: boolean;
  location: IpLocation | null;
  localEstimate?: IpLocation;
  /** The announced BGP prefix that contains the address, and the networks that originate it. */
  routing: { prefix: string; origins: { asn: number; holder: string | null }[] } | null;
  /** The address block's RDAP record. Holder is the registrant organization, or the registry's description line. */
  registration: { registry: string; url: string; name: string | null; holder: string | null; organization: string | null; range: string | null; country: string | null } | null;
  /** The PTR name and whether it resolves back to the address. Null means the forward check did not finish. */
  reverseDns: { name: string; confirmed: boolean | null } | null;
  /** Current Tor Project bulk-list membership for IPv4. Null means unsupported or unavailable. */
  torExit: boolean | null;
  /** Sources that failed or timed out. */
  unavailable: LookupSource[];
}

const text = (value: unknown, max = 160) => (typeof value === "string" && value.trim() && !/[\p{Cc}\p{Cf}]/u.test(value) ? value.trim().slice(0, max) : null);
const record = (value: unknown) => (value && typeof value === "object" ? value as Record<string, unknown> : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const countryCode = (value: unknown) => (typeof value === "string" && /^[A-Z]{2}$/.test(value) ? value : null);

function locationCoordinates(latitude: unknown, longitude: unknown): IpLocation["coordinates"] {
  return typeof latitude === "number" && typeof longitude === "number" && Math.abs(latitude) <= 90
    && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

function radiusKm(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 20_038 ? value : null;
}

function containingNetwork(value: unknown, ip: string) {
  const cidr = text(value, 50);
  if (!cidr) return null;
  const family = familyOf(ip);
  if (!blockList(family, [cidr]).check(ip, family)) return null;
  return { cidr, bits: Number(cidr.split("/")[1]) };
}

/** Registries can refer a query to another known registry. Fixed API endpoints cannot redirect. */
async function getJson(url: string, accept: string, signal: AbortSignal, hops = 0): Promise<{ body: unknown; url: string } | null> {
  const response = await fetch(url, { headers: { accept }, redirect: "manual", signal });
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    const location = response.headers.get("location");
    const next = location ? new URL(location, url) : null;
    if (!next || !registryUrl(next) || hops === 0) throw new Error("Unexpected redirect");
    return getJson(next.href, accept, signal, hops - 1);
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 404) return null;
    throw new Error(`HTTP ${response.status}`);
  }
  return { body: await response.json(), url };
}

async function ripestat(endpoint: string, ip: string, signal: AbortSignal) {
  const url = `${RIPESTAT}/${endpoint}/data.json?resource=${encodeURIComponent(ip)}&sourceapp=advay-portfolio`;
  const body = record((await getJson(url, "application/json", signal))?.body);
  if (body.status !== "ok") throw new Error(`RIPEstat ${endpoint} failed`);
  return record(body.data);
}

async function geoLite(ip: string, signal: AbortSignal): Promise<IpLocation | null> {
  const data = await ripestat("maxmind-geo-lite", ip, AbortSignal.any([signal, AbortSignal.timeout(2_500)]));
  const candidates = list(data.located_resources).flatMap((resource) => list(record(resource).locations)).map(record)
    .flatMap((place) => {
      const country = countryCode(place.country);
      const network = list(place.resources).map((value) => containingNetwork(value, ip))
        .filter((value) => value !== null).sort((a, b) => b.bits - a.bits)[0];
      if (!country || !network) return [];
      return [{
        place, country, network,
        region: text(place.region, 80),
        city: text(place.city, 80),
      }];
    })
    .sort((a, b) => b.network.bits - a.network.bits);
  const [best] = candidates;
  if (!best) return null;
  const peers = candidates.filter(({ network }) => network.bits === best.network.bits);
  if (peers.some(({ country }) => country !== best.country)) return null;
  const { latitude, longitude, covered_percentage } = best.place;
  const consistent = peers.every(({ city, region, place }) => city === best.city && region === best.region
    && place.latitude === latitude && place.longitude === longitude);
  const city = consistent ? best.city : null;
  const region = consistent ? best.region : null;
  const radius = radiusKm(best.place.accuracy_radius);
  const coordinates = city || (region && radius) ? locationCoordinates(latitude, longitude) : null;
  return {
    source: "ripestat",
    country: best.country,
    region,
    city,
    timeZone: consistent ? text(best.place.time_zone, 80) : null,
    coordinates,
    accuracyRadiusKm: coordinates ? radius : null,
    network: best.network.cidr,
    coveragePercent: consistent && typeof covered_percentage === "number" && covered_percentage >= 0 && covered_percentage <= 100
      ? covered_percentage : null,
    dataAsOf: text(data.result_time, 30),
  };
}

const TRAIT_FLAGS = {
  is_anycast: "Anycast", is_anonymous_vpn: "VPN", is_hosting_provider: "Hosting provider",
  is_public_proxy: "Public proxy", is_residential_proxy: "Residential proxy", is_tor_exit_node: "Tor exit",
};

function networkTraits(traits: Record<string, unknown>) {
  const domain = text(traits.domain, 253);
  return {
    organization: text(traits.organization),
    isp: text(traits.isp),
    domain: domain && /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(domain) ? domain.toLowerCase() : null,
    connection: text(traits.connection_type, 40),
    flags: Object.entries(TRAIT_FLAGS).filter(([key]) => traits[key] === true).map(([, label]) => label),
  };
}

/** A direct City response can include a region, a time zone and an accuracy radius. */
async function maxmindCity(ip: string, signal: AbortSignal): Promise<IpLocation | null> {
  const accountId = process.env.MAXMIND_ACCOUNT_ID?.trim();
  const licenseKey = process.env.MAXMIND_LICENSE_KEY?.trim();
  if (!accountId || !licenseKey) return null;
  const geoip = process.env.MAXMIND_CITY_SERVICE === "geoip";
  const host = geoip ? "geoip.maxmind.com" : "geolite.info";
  const response = await fetch(`https://${host}/geoip/v2.1/city/${encodeURIComponent(ip)}`, {
    headers: { authorization: `Basic ${Buffer.from(`${accountId}:${licenseKey}`).toString("base64")}` },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(2_500)]),
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 404) return null;
    throw new Error(`MaxMind HTTP ${response.status}`);
  }
  const data = record(await response.json());
  const traits = record(data.traits);
  const network = containingNetwork(traits.network, ip);
  if (lookupAddress(traits.ip_address) !== ip || !network) throw new Error("Unexpected MaxMind network");
  const country = countryCode(record(data.country).iso_code);
  if (!country) return null;
  const region = text(record(record(list(data.subdivisions).at(-1)).names).en, 80);
  const city = text(record(record(data.city).names).en, 80);
  const location = record(data.location);
  const radius = radiusKm(location.accuracy_radius);
  const coordinates = (city || region) && radius ? locationCoordinates(location.latitude, location.longitude) : null;
  return {
    source: geoip ? "maxmind-geoip" : "maxmind-geolite",
    country,
    region,
    city,
    timeZone: text(location.time_zone, 80),
    coordinates,
    accuracyRadiusKm: coordinates ? radius : null,
    network: network.cidr,
    coveragePercent: null,
    dataAsOf: null,
    ...(geoip ? { traits: networkTraits(traits) } : {}),
  };
}

async function routing(ip: string, signal: AbortSignal): Promise<IpLookupResult["routing"]> {
  // Network Info is the smaller IP-specific alternative when Prefix Overview is slow.
  const data = await ripestat("prefix-overview", ip, AbortSignal.any([signal, AbortSignal.timeout(2_500)])).catch(() => null);
  if (!data) {
    const info = await ripestat("network-info", ip, signal);
    const prefix = containingNetwork(info.prefix, ip)?.cidr;
    const origins = list(info.asns).map((asn) => typeof asn === "string" && /^\d+$/.test(asn) ? Number(asn) : asn)
      .filter((asn): asn is number => typeof asn === "number" && Number.isSafeInteger(asn) && asn > 0 && asn < 4294967295)
      .map((asn) => ({ asn, holder: null }));
    return prefix && origins.length ? { prefix, origins } : null;
  }
  const prefix = text(data.resource, 50);
  if (data.announced !== true || !prefix || !containingNetwork(prefix, ip)) return null;
  const origins = list(data.asns).map(record).filter(({ asn }) => typeof asn === "number" && Number.isSafeInteger(asn) && asn > 0 && asn < 4294967295)
    .map((origin) => ({ asn: origin.asn as number, holder: text(origin.holder) }));
  return { prefix, origins };
}

type Bootstrap = { refreshAt: number; services: Promise<[BlockList, string][]> };
const bootstraps = new Map<Family, Bootstrap>();

/** IANA's RDAP bootstrap file maps each allocated block to the regional internet registry that holds it. */
function rdapServices(family: Family) {
  const cached = bootstraps.get(family);
  if (cached && Date.now() < cached.refreshAt) return cached.services;
  const entry: Bootstrap = {
    refreshAt: Infinity,
    services: getJson(`https://data.iana.org/rdap/${family}.json`, "application/json", AbortSignal.timeout(TIMEOUT_MS))
      .then((file) => list(record(file?.body).services).flatMap((service) => {
        const [cidrs, urls] = list(service);
        const base = list(urls).find((url): url is string => typeof url === "string" && URL.canParse(url) && registryUrl(new URL(url)));
        return base ? [[blockList(family, list(cidrs)), base.endsWith("/") ? base : base + "/"] as [BlockList, string]] : [];
      }))
      .then((services) => {
        if (!services.length) throw new Error("Empty RDAP bootstrap");
        entry.refreshAt = Date.now() + BOOTSTRAP_MS;
        return services;
      }).catch((error: unknown) => {
        entry.refreshAt = Date.now() + 5 * 60 * 1000;
        throw error;
      }),
  };
  bootstraps.set(family, entry);
  return entry.services;
}

const REGISTRIES: Record<string, string> = {
  "rdap.arin.net": "ARIN", "rdap.db.ripe.net": "RIPE NCC", "rdap.apnic.net": "APNIC", "rdap.lacnic.net": "LACNIC",
  "rdap.afrinic.net": "AFRINIC", "rdap.registro.br": "Registro.br", "krnic.rdap.apnic.net": "KRNIC", "twnic.rdap.apnic.net": "TWNIC",
};

function registryUrl(url: URL) {
  return url.protocol === "https:" && !url.port && !url.username && !url.password
    && Object.hasOwn(REGISTRIES, url.hostname);
}

function registrantOrganizations(value: unknown): string[] {
  return list(value).map(record).flatMap((entity) => {
    const card = list(list(entity.vcardArray)[1]).map(list);
    const field = (name: string) => text(card.find((property) => property[0] === name)?.[3]);
    const kind = field("kind");
    const name = kind === "org" ? field("fn") ?? field("org") : !kind ? field("org") : null;
    const names = list(entity.roles).includes("registrant") && name ? [name] : [];
    return names.concat(registrantOrganizations(entity.entities));
  });
}

async function registration(ip: string, signal: AbortSignal): Promise<IpLookupResult["registration"]> {
  const family = familyOf(ip);
  const base = (await rdapServices(family)).find(([ranges]) => ranges.check(ip, family))?.[1];
  if (!base) return null;
  const found = await getJson(`${base}ip/${ip}`, "application/rdap+json", signal, 3);
  const body = record(found?.body);
  if (!found || body.objectClassName !== "ip network") return null;
  const cidrs = list(body.cidr0_cidrs).map(record)
    .map((cidr) => `${String(cidr.v4prefix ?? cidr.v6prefix ?? "").toLowerCase()}/${Number(cidr.length)}`)
    .filter((cidr) => isIP(cidr.split("/")[0]));
  const start = lookupAddress(body.startAddress);
  const end = lookupAddress(body.endAddress);
  if (!start || !end || familyOf(start) !== family || familyOf(end) !== family) return null;
  const addresses = new BlockList();
  addresses.addRange(start, end, family);
  if (!addresses.check(ip, family)) return null;
  // several registrant organizations can share an allocation. only surface an unambiguous name.
  const names = [...new Set(registrantOrganizations(body.entities))];
  const organization = names.length === 1 ? names[0] : null;
  // RIPE publishes descr lines as untitled remarks, and APNIC titles them "description".
  const description = list(body.remarks).map(record)
    .filter((remark) => remark.title === undefined || /^description$/i.test(String(remark.title)))
    .flatMap((remark) => list(remark.description)).map((line) => text(line)).find(Boolean) ?? null;
  const host = new URL(found.url).hostname;
  return {
    registry: REGISTRIES[host] ?? host,
    url: found.url,
    name: text(body.name, 80),
    organization,
    holder: organization ?? description,
    range: cidrs.length === 1 && containingNetwork(cidrs[0], ip) ? cidrs[0] : `${start} – ${end}`,
    country: countryCode(body.country),
  };
}

const NO_RECORD = new Set(["ENOTFOUND", "ENODATA"]);
const code = (error: unknown) => record(error).code;

/** A PTR name is set by whoever controls the reverse zone, so it only counts as confirmed when it resolves back. */
async function reverseDns(ip: string, signal: AbortSignal): Promise<IpLookupResult["reverseDns"]> {
  signal.throwIfAborted();
  const resolver = new Resolver({ timeout: 1_500, tries: 2 });
  const cancel = () => resolver.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const name = await resolver.reverse(ip).then((names) => text(names[0], 253), (error: unknown) => {
      if (NO_RECORD.has(code(error) as string)) return null;
      throw error;
    });
    if (!name) return null;
    const confirmed = await (familyOf(ip) === "ipv6" ? resolver.resolve6(name) : resolver.resolve4(name)).then(
      (addresses) => addresses.some((address) => lookupAddress(address) === ip),
      (error: unknown) => (NO_RECORD.has(code(error) as string) ? false : null),
    );
    return { name, confirmed };
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

let torList: { refreshAt: number; addresses: Promise<Set<string>> } | undefined;

/** Match locally against the Tor Project's published IPv4 exits without sending it the visitor IP. */
async function listedTorExit(ip: string) {
  if (isIP(ip) !== 4) return null;
  if (!torList || Date.now() >= torList.refreshAt) {
    const entry = {
      refreshAt: Infinity,
      addresses: fetch(TOR_LIST, { redirect: "error", signal: AbortSignal.timeout(2_500) }).then(async (response) => {
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error(`Tor list HTTP ${response.status}`);
        }
        const entries = (await response.text()).split("\n").map((line) => line.trim()).filter((line) => isIP(line) === 4);
        if (!entries.length) throw new Error("Empty Tor exit list");
        entry.refreshAt = Date.now() + 30 * 60 * 1000;
        return new Set(entries);
      }).catch((error: unknown) => {
        entry.refreshAt = Date.now() + 2 * 60 * 1000;
        throw error;
      }),
    };
    torList = entry;
  }
  return (await torList.addresses).has(ip);
}

/** Look up a recorded address in public sources. Each source can fail on its own without hiding the others. */
export async function lookupIp(value: unknown): Promise<IpLookupResult | null> {
  const ip = lookupAddress(value);
  if (!ip) return null;
  const checkedAt = Date.now();
  if (!isPublicAddress(ip)) {
    return { ip, checkedAt, public: false, location: null, routing: null, registration: null, reverseDns: null, torExit: null, unavailable: [] };
  }
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const unavailable: LookupSource[] = [];
  const locationEvidence = maxmindCity(ip, signal).catch(() => {
    unavailable.push("maxmind");
    return null;
  }).then((direct) => direct ?? geoLite(ip, signal));
  const [location, route, registry, ptr, torExit] = await Promise.allSettled([
    locationEvidence, routing(ip, signal), registration(ip, signal), reverseDns(ip, signal), listedTorExit(ip),
  ]);
  function settled<T>(source: LookupSource, result: PromiseSettledResult<T>) {
    if (result.status === "fulfilled") return result.value;
    unavailable.push(source);
    return null;
  }
  return {
    ip, checkedAt, public: true,
    location: settled("location", location),
    routing: settled("routing", route),
    registration: settled("registration", registry),
    reverseDns: settled("reverseDns", ptr),
    torExit: settled("torExit", torExit),
    unavailable,
  };
}
