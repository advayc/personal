import type { IpLocation } from "./ipLookup";
import type { Visit } from "./shared";

export const LOCATION_SOURCES = {
  capture: "Vercel at capture",
  ripestat: "RIPEstat GeoLite2",
  "maxmind-geolite": "MaxMind GeoLite City",
  "maxmind-geoip": "MaxMind GeoIP City Plus",
  dbip: "DB-IP City Lite",
};

export type Estimate = Pick<IpLocation, "country" | "city" | "region" | "coordinates" | "accuracyRadiusKm"> & {
  source: keyof typeof LOCATION_SOURCES;
};

const countries = new Intl.DisplayNames("en-CA", { type: "region" });

const regionNames = new Map<string, string>();

export function countryCode(value: unknown) {
  return typeof value === "string" && /^[A-Z]{2}$/.test(value) && value !== "ZZ" && value !== "XX" ? value : null;
}

export function locationCoordinates(latitude: unknown, longitude: unknown, round = false) {
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90
    || typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  const lat = round ? Math.round(latitude * 10_000) / 10_000 : latitude;
  const lon = round ? Math.round(longitude * 10_000) / 10_000 : longitude;
  // Several providers use the intersection of the equator and prime meridian
  // as a placeholder. Zero on just one axis is a valid estimate.
  return lat === 0 && lon === 0 ? null : { latitude: lat, longitude: lon };
}

export function locationLabel({ city, region, country }: Pick<Visit, "city" | "region" | "country">) {
  const code = countryCode(country);
  if (code && !regionNames.has(code)) regionNames.set(code, countries.of(code) ?? code);
  return [...new Set([city, region, code && regionNames.get(code)].filter(Boolean))].join(", ") || "unknown";
}

export function captureEstimate(visit: Visit): Estimate | null {
  const country = countryCode(visit.country);
  if (!country) return null;
  const { city, region, captureCoordinates: point } = visit;
  return {
    source: "capture", city, region, country, accuracyRadiusKm: null,
    coordinates: city && point ? locationCoordinates(point.latitude, point.longitude) : null,
  };
}
