type HeaderReader = (name: string) => unknown;

function readText(value: unknown, decode = false) {
  if (typeof value !== "string" || value.length > 200) return null;
  try {
    const text = (decode ? decodeURIComponent(value) : value).trim();
    return text && !/[\p{Cc}]/u.test(text) ? text.slice(0, 80) : null;
  } catch {
    return null;
  }
}

function readCoordinate(value: unknown, limit: number) {
  if (typeof value !== "string" || !/^-?\d{1,3}(?:\.\d+)?$/.test(value)) return null;
  const coordinate = Number(value);
  // Preserve the provider’s city estimate without adding digits beyond the header precision.
  return Math.abs(coordinate) <= limit ? Math.round(coordinate * 10_000) / 10_000 : null;
}

export function captureLocation(header: HeaderReader, fromVercel: boolean) {
  const get = (name: string) => fromVercel ? header(`x-vercel-ip-${name}`) : null;
  const city = readText(get("city"), true);
  const region = readText(get("country-region"));
  const country = readText(get("country"));
  const timeZone = readText(get("timezone"));
  const latitude = readCoordinate(get("latitude"), 90);
  const longitude = readCoordinate(get("longitude"), 180);
  const countryCode = country && /^[A-Z]{2}$/.test(country) ? country : null;

  return {
    city,
    region,
    country: countryCode,
    captureTimeZone: timeZone && /^[A-Za-z0-9_+/-]+$/.test(timeZone) ? timeZone : null,
    captureCoordinates: city && countryCode && latitude !== null && longitude !== null
      ? { latitude, longitude }
      : null,
  };
}
