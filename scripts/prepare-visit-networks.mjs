import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { Reader } from "mmdb-lib";

const dir = ".visit-data";
const file = `${dir}/dbip-asn.mmdb`;
const temporary = `${file}.${process.pid}.tmp`;
const now = new Date();
const months = [0, 1].map((offset) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1)).toISOString().slice(0, 7));

function edition(data) {
  const { databaseType, buildEpoch } = new Reader(data).metadata;
  if (!databaseType.startsWith("DBIP-ASN-Lite")) throw new Error("Unexpected network database");
  return buildEpoch.toISOString().slice(0, 7);
}

const cached = await readFile(file).then(edition).catch(() => null);
for (const month of months) {
  if (cached === month) break;
  try {
    // the previous edition covers the first days of a month before a new release.
    const response = await fetch(`https://download.db-ip.com/free/dbip-asn-lite-${month}.mmdb.gz`, {
      redirect: "error", signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    const data = gunzipSync(Buffer.from(await response.arrayBuffer()), { maxOutputLength: 40_000_000 });
    if (edition(data) !== month) throw new Error("Unexpected network database edition");
    await mkdir(dir, { recursive: true });
    await writeFile(temporary, data);
    await rename(temporary, file);
    console.log(`Prepared DB-IP network directory (${month}).`);
    break;
  } catch (error) {
    await rm(temporary, { force: true });
    console.warn(`DB-IP ${month} unavailable: ${error.message}`);
  }
}
