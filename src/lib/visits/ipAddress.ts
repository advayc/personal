import { BlockList, isIP } from "node:net";

export type Family = "ipv4" | "ipv6";
export const familyOf = (ip: string): Family => (isIP(ip) === 6 ? "ipv6" : "ipv4");

export function blockList(family: Family, cidrs: unknown[]) {
  const list = new BlockList();
  for (const cidr of cidrs) {
    const match = typeof cidr === "string" ? /^([0-9a-f:.]+)\/(\d{1,3})$/i.exec(cidr) : null;
    const bits = Number(match?.[2]);
    if (match && isIP(match[1]) && familyOf(match[1]) === family && bits <= (family === "ipv6" ? 128 : 32)) {
      list.addSubnet(match[1], bits, family);
    }
  }
  return list;
}

// IANA special-purpose blocks that are not globally reachable, plus multicast and reserved space.
const NOT_PUBLIC = {
  ipv4: blockList("ipv4", [
    "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24",
    "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3",
  ]),
  ipv6: blockList("ipv6", [
    "::/96", "::ffff:0:0/96", "64:ff9b:1::/48", "100::/64", "100:0:0:1::/64", "2001:2::/48",
    "2001:10::/28", "2001:db8::/32", "3fff::/20", "5f00::/16", "fc00::/7", "fe80::/10", "fec0::/10", "ff00::/8",
  ]),
};

/** The canonical form of a stored address, or null when the value is not a single IP address. */
export function lookupAddress(value: unknown) {
  if (typeof value !== "string" || value.length > 45 || value.includes("%")) return null;
  const family = isIP(value);
  if (family === 4) return value;
  if (family !== 6) return null;
  const ip = new URL(`http://[${value}]`).hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(ip);
  if (!mapped) return ip;
  const high = parseInt(mapped[1], 16);
  const low = parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

export function isPublicAddress(ip: string) {
  if (!isIP(ip) || ip.includes("%")) return false;
  const family = familyOf(ip);
  return !NOT_PUBLIC[family].check(ip, family);
}
