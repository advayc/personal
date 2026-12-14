import { readFile } from "node:fs/promises";
import path from "node:path";
import { Reader, type CityResponse } from "mmdb-lib";
import { isPublicAddress, lookupAddress } from "./ipAddress.ts";
import type { IpLocation } from "./ipLookup";

let directory: Promise<Reader<CityResponse> | null> | undefined;

async function openCity() {
  const data = await readFile(path.join(process.cwd(), ".visit-data", "dbip-city.mmdb"));
  const reader = new Reader<CityResponse>(data);
  return reader.metadata.databaseType === "DBIP-City-Lite" ? reader : null;
}

// This larger file is traced only into the on-demand lookup route, never loaded during collection or list refreshes.
export async function localCity(value: unknown): Promise<IpLocation | null> {
  const ip = lookupAddress(value);
  if (!ip || !isPublicAddress(ip)) return null;
  directory ??= openCity().catch(() => null);
  const reader = await directory;
  if (!reader) return null;
  try {
    const record = reader.get(ip);
    const country = record?.country?.iso_code;
    if (!country || !/^[A-Z]{2}$/.test(country) || country === "ZZ") return null;
    const city = record?.city?.names?.en?.slice(0, 80) || null;
    const region = record?.subdivisions?.[0]?.names?.en?.slice(0, 80) || null;
    const { latitude, longitude } = record?.location ?? {};
    const coordinates = city && typeof latitude === "number" && typeof longitude === "number"
      && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? { latitude: Math.round(latitude * 10_000) / 10_000, longitude: Math.round(longitude * 10_000) / 10_000 }
      : null;
    return {
      source: "dbip", country, city, region, coordinates,
      dataAsOf: reader.metadata.buildEpoch.toISOString().slice(0, 10),
      timeZone: null, accuracyRadiusKm: null, coveragePercent: null, network: null,
    };
  } catch {
    return null;
  }
}
