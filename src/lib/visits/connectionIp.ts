import { isIP } from "node:net";

// a forwarding chain cannot tell us which hop supplied the address.
export function connectionIp(forwardedFor: unknown, socketAddress: unknown, vercel: boolean): string | null {
  const raw = vercel ? forwardedFor : socketAddress;
  if (typeof raw !== "string") return null;
  const ip = raw.trim();
  return !ip.includes("%") && isIP(ip) ? ip : null;
}
