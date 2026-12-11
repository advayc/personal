import { readFile } from "node:fs/promises";
import path from "node:path";
import { Reader, type AsnResponse } from "mmdb-lib";
import { isPublicAddress, lookupAddress } from "./ipLookup.ts";

async function openDirectory() {
  const data = await readFile(path.join(process.cwd(), ".visit-data", "dbip-asn.mmdb"));
  const reader = new Reader<AsnResponse>(data);
  return {
    edition: reader.metadata.buildEpoch.toISOString().slice(0, 10),
    lookup(value: unknown) {
      const ip = lookupAddress(value);
      if (!ip || !isPublicAddress(ip)) return null;
      const record = reader.get(ip);
      if (!record?.autonomous_system_number || !record.autonomous_system_organization) return null;
      return { asn: record.autonomous_system_number, operator: record.autonomous_system_organization };
    },
  };
}

export type NetworkDirectory = Awaited<ReturnType<typeof openDirectory>>;
let directory: Promise<NetworkDirectory | null> | undefined;

// only the signed-in dashboard opens the local snapshot. visitors never wait for a lookup.
export function loadNetworkDirectory() {
  return directory ??= openDirectory().catch(() => null);
}
