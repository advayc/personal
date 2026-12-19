import { countryCode, locationCoordinates } from "./locationEvidence.ts";

type HeaderReader = (name: string) => unknown;

function readText(value: unknown, decode = false) {
  if (typeof value !== "string" || value.length > 200) return null;
  try {
    const text = (decode ? decodeURIComponent(value) : value).trim();
    return text && !/[\p{Cc}\p{Cf}]/u.test(text) ? text.slice(0, 80) : null;
  } catch {
    return null;
  }
}

function readCoordinate(value: unknown) {
  if (typeof value !== "string" || !/^-?\d{1,3}(?:\.\d+)?$/.test(value)) return null;
  return Number(value);
}

export function captureLocation(header: HeaderReader, fromVercel: boolean) {
  const get = (name: string) => fromVercel ? header(`x-vercel-ip-${name}`) : null;
  const city = readText(get("city"), true);
  const region = readText(get("country-region"));
  const country = countryCode(readText(get("country")));
  const timeZone = readText(get("timezone"));
  const latitude = readCoordinate(get("latitude"));
  const longitude = readCoordinate(get("longitude"));

  return {
    city,
    region,
    country,
    captureTimeZone: timeZone && /^[A-Za-z0-9_+/-]+$/.test(timeZone) ? timeZone : null,
    captureCoordinates: city && country ? locationCoordinates(latitude, longitude, true) : null,
  };
}
