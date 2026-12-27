import { readFile } from "node:fs/promises";
import path from "node:path";
import { Reader, type CityResponse } from "mmdb-lib";
import { addressNetwork, isPublicAddress, lookupAddress } from "./ipAddress.ts";
import { countryCode, locationCoordinates } from "./locationEvidence.ts";
import type { IpLocation } from "./ipLookup";

export type CityDirectory = {
  edition: string;
  lookup: (ip: string) => IpLocation | null;
};

// Next bundles the admin page and the lookup API separately. Share one public
// snapshot in production, but let development reload the module and its reader.
const cityKey = Symbol.for("advay.ca.dbip-city.v1");
type CitySnapshot = { file: string; value: CityDirectory | Promise<CityDirectory | null> };
const cache = (process.env.NODE_ENV === "production" ? globalThis : {}) as { [cityKey]?: CitySnapshot };
let unavailable: string | undefined;

async function openCity(file: string): Promise<CityDirectory | null> {
  const data = await readFile(file);
  const reader = new Reader<CityResponse>(data);
  if (reader.metadata.databaseType !== "DBIP-City-Lite") return null;
  const edition = reader.metadata.buildEpoch.toISOString().slice(0, 10);
  return { edition, lookup: (ip) => estimate(reader, ip, edition) };
}

// Only open the large city directory on a detail lookup or when the admin explicitly selects this source.
export async function loadCityDirectory() {
  const file = path.join(process.cwd(), ".visit-data", "dbip-city.mmdb");
  const current = cache[cityKey];
  if (current?.file === file) return current.value;
  if (unavailable === file) return null;

  const snapshot: CitySnapshot = { file, value: openCity(file).catch(() => null) };
  cache[cityKey] = snapshot;
  const directory = await snapshot.value;
  // Drop the opening promise and its request context. Keep a failure local
  // to this bundle so the other route can still try its own first load.
  if (directory) snapshot.value = directory;
  else {
    unavailable = file;
    if (cache[cityKey] === snapshot) delete cache[cityKey];
  }
  return directory;
}

function estimate(reader: Reader<CityResponse>, ip: string, dataAsOf: string): IpLocation | null {
  try {
    const [record, bits] = reader.getWithPrefixLength(ip);
    const country = countryCode(record?.country?.iso_code);
    if (!country) return null;
    const city = record?.city?.names?.en?.slice(0, 80) || null;
    const region = record?.subdivisions?.[0]?.names?.en?.slice(0, 80) || null;
    const { latitude, longitude } = record?.location ?? {};
    const coordinates = city ? locationCoordinates(latitude, longitude, true) : null;
    return {
      source: "dbip", country, city, region, coordinates, dataAsOf,
      timeZone: null, accuracyRadiusKm: null, coveragePercent: null, network: addressNetwork(ip, bits),
    };
  } catch {
    return null;
  }
}

export async function localCity(value: unknown): Promise<IpLocation | null> {
  const ip = lookupAddress(value);
  if (!ip || !isPublicAddress(ip)) return null;
  return (await loadCityDirectory())?.lookup(ip) ?? null;
}
