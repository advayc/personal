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

let directory: Promise<CityDirectory | null> | undefined;

async function openCity(): Promise<CityDirectory | null> {
  const data = await readFile(path.join(process.cwd(), ".visit-data", "dbip-city.mmdb"));
  const reader = new Reader<CityResponse>(data);
  if (reader.metadata.databaseType !== "DBIP-City-Lite") return null;
  const edition = reader.metadata.buildEpoch.toISOString().slice(0, 10);
  return { edition, lookup: (ip) => estimate(reader, ip, edition) };
}

// Only open the large city directory on a detail lookup or when the admin explicitly selects this source.
export function loadCityDirectory() {
  return directory ??= openCity().catch(() => null);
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
