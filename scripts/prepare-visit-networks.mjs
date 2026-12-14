import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { Reader } from "mmdb-lib";
import { compileRelayDirectory } from "../src/lib/visits/relayDirectory.ts";

const dir = ".visit-data";
const openFile = `${dir}/openasn.mmdb`;
const release = "https://github.com/openasn/openasn/releases/download/latest";

async function install(file, data) {
  const temporary = `${file}.${process.pid}.tmp`;
  await mkdir(dir, { recursive: true });
  try {
    await writeFile(temporary, data);
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function download(url, limit, redirect = "error", timeout = 30_000) {
  const response = await fetch(url, { redirect, signal: AbortSignal.timeout(timeout) });
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw new Error(`Unexpected download response (HTTP ${response.status})`);
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) throw new Error("Download too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function edition(data, type) {
  const { databaseType, buildEpoch } = new Reader(data).metadata;
  if (!databaseType.startsWith(type)) throw new Error("Unexpected network database");
  return buildEpoch.toISOString().slice(0, 7);
}

async function prepareDbip(kind) {
  const dbipFile = `${dir}/dbip-${kind}.mmdb`;
  const city = kind === "city";
  const type = city ? "DBIP-City-Lite" : "DBIP-ASN-Lite";
  const cached = await readFile(dbipFile).then((data) => edition(data, type)).catch(() => null);
  const now = new Date();
  // The previous edition covers the first days of a month before a new release.
  for (const offset of [0, 1]) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1)).toISOString().slice(0, 7);
    if (cached === month) return;
    try {
      const gzip = await download(`https://download.db-ip.com/free/dbip-${kind}-lite-${month}.mmdb.gz`,
        city ? 90_000_000 : 20_000_000, "error", city ? 60_000 : 30_000);
      const data = gunzipSync(gzip, { maxOutputLength: city ? 160_000_000 : 40_000_000 });
      if (edition(data, type) !== month) throw new Error("Unexpected network database edition");
      await install(dbipFile, data);
      console.log(`Prepared DB-IP ${kind} directory (${month}).`);
      return;
    } catch (error) {
      console.warn(`DB-IP ${kind} ${month} unavailable: ${error.message}`);
    }
  }
}

function openEdition(data) {
  const { databaseType, buildEpoch, description } = new Reader(data).metadata;
  const first = description?.en?.split("\n")[0] ?? "";
  if (databaseType !== "OpenASN-Core-v1" || !first.includes("schema_version=1;") ||
      !first.includes("classification_profile=core-v1;") || !first.includes("lookup_policy_version=1;")) {
    throw new Error("Unsupported OpenASN database");
  }
  return buildEpoch.getTime();
}

async function prepareOpenAsn() {
  const cached = await readFile(openFile).catch(() => null);
  let previous = null;
  if (cached) {
    try { previous = openEdition(cached); } catch { /* replace an unreadable copy */ }
  }
  if (previous && Date.now() - (await stat(openFile)).mtimeMs < 86_400_000) return;
  const manifest = JSON.parse((await download(`${release}/manifest.json`, 128_000, "follow")).toString());
  const file = manifest.files?.find((entry) => entry.name === "openasn.mmdb");
  const spec = file?.export;
  const built = Date.parse(manifest.build_id);
  if (manifest.edition !== "core" || !Number.isFinite(built) || spec?.schema_version !== 1 ||
      spec.classification_profile !== "core-v1" || spec.lookup_policy_version !== 1 ||
      !Number.isSafeInteger(file.bytes) || file.bytes < 1 || file.bytes > 32_000_000) {
    throw new Error("Unsupported OpenASN manifest");
  }
  if (previous && previous > built) return;
  const sha256 = (data) => createHash("sha256").update(data).digest("hex");
  if (previous === built && sha256(cached) === file.sha256) return;
  const data = await download(`${release}/openasn.mmdb`, file.bytes, "follow");
  if (data.length !== file.bytes || sha256(data) !== file.sha256 || openEdition(data) !== built) {
    throw new Error("OpenASN checksum or edition mismatch");
  }
  await install(openFile, data);
  console.log(`Prepared OpenASN network types (${manifest.build_id.slice(0, 10)}).`);
}

async function prepareRelays() {
  const file = `${dir}/apple-relays.json`;
  const cached = await stat(file).catch(() => null);
  if (cached && Date.now() - cached.mtimeMs < 86_400_000) return;
  const csv = await download("https://mask-api.icloud.com/egress-ip-ranges.csv", 32_000_000);
  const ranges = compileRelayDirectory(csv.toString());
  await install(file, JSON.stringify(ranges));
  console.log(`Prepared iCloud Private Relay ranges (${ranges.date}).`);
}

// Every directory is optional. A failed download leaves the previous copy in place.
await Promise.all([
  prepareDbip("asn"),
  prepareDbip("city"),
  prepareRelays().catch((error) => console.warn(`Apple relay ranges unavailable: ${error.message}`)),
  prepareOpenAsn().catch((error) => console.warn(`OpenASN unavailable: ${error.message}`)),
]);
