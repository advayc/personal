import { readFile } from "node:fs/promises";
import path from "node:path";
import { Reader, type AsnResponse } from "mmdb-lib";
import { matchesRelay, type RelayDirectory } from "./relayDirectory.ts";
import { isPublicAddress, lookupAddress } from "./ipAddress.ts";

const NETWORK_TYPES = {
  business: "Business",
  education: "Education & research",
  government: "Government",
  residential_isp: "Internet provider",
  mobile: "Mobile carrier",
  hosting: "Hosting / cloud",
  vpn: "VPN",
  enterprise_gateway: "Shared enterprise gateway",
} as const;

type NetworkType = keyof typeof NETWORK_TYPES;
type Classification = { asn?: number; as_org?: string; core_verdict?: string; cdn?: boolean };
const validAsn = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value < 4294967295;

function operatorName(value: unknown) {
  return typeof value === "string" && value.trim() && !/[\p{Cc}\p{Cf}]/u.test(value) ? value.trim().slice(0, 160) : null;
}

/** A routing change can put the same address in different ASes between directory editions. */
export function networkEvidence(dbip: AsnResponse | null, open: Classification | null, relay = false) {
  const primary = validAsn(dbip?.autonomous_system_number) ? dbip.autonomous_system_number : null;
  const secondary = validAsn(open?.asn) ? open.asn : null;
  const asn = primary ?? secondary;
  const conflict = Boolean(primary && secondary && primary !== secondary);
  const name = primary && operatorName(dbip?.autonomous_system_organization);
  const operator = name || (secondary && !conflict ? operatorName(open?.as_org) : null);
  const verdict = open?.core_verdict;
  const category = secondary && !conflict && verdict && Object.hasOwn(NETWORK_TYPES, verdict) ? verdict as NetworkType : null;
  const type = relay ? "iCloud Private Relay" : category === "hosting" && open?.cdn === true ? "Content delivery" : category && NETWORK_TYPES[category];
  if (!asn && !type) return null;
  return {
    asn,
    operator,
    source: name || (!operator && primary) ? "DB-IP" : "OpenASN",
    type,
    alternateAsn: conflict ? secondary : null,
  };
}

async function readerFor(file: Promise<Buffer>, expected: string) {
  try {
    const reader = new Reader<AsnResponse>(await file);
    if (!reader.metadata.databaseType.startsWith(expected)) return null;
    const edition = reader.metadata.buildEpoch.toISOString().slice(0, 10);
    return {
      edition,
      get(ip: string) {
        try { return reader.get(ip); } catch { return null; }
      },
    };
  } catch {
    return null;
  }
}

async function openDirectory() {
  const [dbip, open, relays] = await Promise.all([
    readerFor(readFile(path.join(process.cwd(), ".visit-data", "dbip-asn.mmdb")), "DBIP-ASN-Lite"),
    readerFor(readFile(path.join(process.cwd(), ".visit-data", "openasn.mmdb")), "OpenASN-Core-v1"),
    readFile(path.join(process.cwd(), ".visit-data", "apple-relays.json"), "utf8").then((contents) => {
      const data = JSON.parse(contents) as RelayDirectory;
      return Array.isArray(data.ipv4) && Array.isArray(data.ipv6) && typeof data.date === "string" ? data : null;
    }).catch(() => null),
  ]);
  if (!dbip && !open && !relays) return null;
  return {
    edition: dbip?.edition ?? null,
    typeEdition: open?.edition ?? null,
    relayEdition: relays?.date ?? null,
    lookup(value: unknown) {
      const ip = lookupAddress(value);
      if (!ip || !isPublicAddress(ip)) return null;
      // mmdb-lib's type union only covers MaxMind schemas. OpenASN uses custom keys.
      const classification = open?.get(ip) as Classification | null | undefined;
      return networkEvidence(dbip?.get(ip) ?? null, classification ?? null, relays ? matchesRelay(ip, relays) : false);
    },
  };
}

export type NetworkDirectory = NonNullable<Awaited<ReturnType<typeof openDirectory>>>;
let directory: ReturnType<typeof openDirectory> | undefined;

// Only the signed-in dashboard opens these local snapshots. Visitors never wait on an IP lookup.
export function loadNetworkDirectory() {
  return directory ??= openDirectory();
}
