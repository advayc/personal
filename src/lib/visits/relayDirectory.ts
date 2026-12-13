import { isIP } from "node:net";

type Range = [string, string];
export type RelayDirectory = { date: string; ipv4: Range[]; ipv6: Range[] };

// Fixed-width hex makes a range comparison exact for IPv6 without converting it to a JS number.
// Both callers provide validated, unmapped IPs.
function addressHex(ip: string) {
  if (!ip.includes(":")) return Buffer.from(ip.split(".").map(Number)).toString("hex");
  const [left, right = ""] = ip.toLowerCase().split("::");
  const hex = (part: string) => part ? part.split(":").map((field) => field.padStart(4, "0")).join("") : "";
  const tail = hex(right);
  return hex(left).padEnd(32 - tail.length, "0") + tail;
}

function merge(ranges: Range[]) {
  const result: Range[] = [];
  ranges.sort(([a], [b]) => a === b ? 0 : a < b ? -1 : 1);
  for (const [start, end] of ranges) {
    const last = result.at(-1);
    if (last && BigInt("0x" + start) <= BigInt("0x" + last[1]) + BigInt(1)) {
      if (end > last[1]) last[1] = end;
    } else result.push([start, end]);
  }
  return result;
}

// Build only. Drop Apple's geographic fields and collapse adjacent ranges before packaging.
export function compileRelayDirectory(csv: string): RelayDirectory {
  const ipv4: Range[] = [];
  const ipv6: Range[] = [];
  for (const line of csv.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const match = /^([0-9a-f:.]+)\/(\d{1,3}),/i.exec(line);
    if (!match) throw new Error("Invalid relay prefix");
    const [, ip, bits] = match;
    const family = isIP(ip);
    const width = family === 4 ? 32 : 128;
    if (!family || (family === 6 && ip.includes(".")) || Number(bits) > width || Number(bits) < (family === 4 ? 8 : 16)) {
      throw new Error("Invalid relay network");
    }
    const start = addressHex(ip);
    const size = BigInt(1) << BigInt(width - Number(bits));
    const first = BigInt("0x" + start);
    if (first % size) throw new Error("Misaligned relay prefix");
    const end = (first + size - BigInt(1)).toString(16).padStart(start.length, "0");
    (family === 4 ? ipv4 : ipv6).push([start, end]);
  }
  if (!ipv4.length || !ipv6.length) throw new Error("Incomplete relay feed");
  return { date: new Date().toISOString().slice(0, 10), ipv4: merge(ipv4), ipv6: merge(ipv6) };
}

export function matchesRelay(ip: string, directory: RelayDirectory) {
  const key = addressHex(ip);
  const ranges = ip.includes(":") ? directory.ipv6 : directory.ipv4;
  let low = 0, high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1;
    const [first, last] = ranges[middle];
    if (key < first) high = middle - 1;
    else if (key > last) low = middle + 1;
    else return true;
  }
  return false;
}
