import { captureLocation } from "./captureLocation.ts";
import { isPublicAddress, lookupAddress } from "./ipAddress.ts";
import { PROXY_FLAGS } from "./shared.ts";

// Only a single address from the server's trusted connection is useful. Never pick a hop from a chain.
export function connectionIp(forwardedFor: unknown, socketAddress: unknown, vercel: boolean) {
  const raw = vercel ? forwardedFor : socketAddress;
  return typeof raw === "string" ? lookupAddress(raw.trim()) : null;
}

type HeaderReader = (name: string) => unknown;

function trustedAddress(header: HeaderReader, socketAddress: unknown, vercel: boolean) {
  if (!vercel) return { ip: connectionIp(null, socketAddress, false), ipHeader: "socket" } as const;
  const forwarded = header("x-vercel-forwarded-for");
  if (forwarded != null) return { ip: connectionIp(forwarded, null, true), ipHeader: "x-vercel-forwarded-for" } as const;

  // Vercel overwrites X-Forwarded-For. Only use its fallback if both platform headers agree.
  const ip = connectionIp(header("x-forwarded-for"), null, true);
  const real = connectionIp(header("x-real-ip"), null, true);
  return { ip: ip && ip === real ? ip : null, ipHeader: "x-forwarded-for" } as const;
}

export function captureConnection(header: HeaderReader, socketAddress: unknown, vercel: boolean) {
  const { ip, ipHeader } = trustedAddress(header, socketAddress, vercel);
  const located = vercel && !!ip && isPublicAddress(ip);
  const source = located && header("x-vercel-waf-source");
  const tokens = typeof source === "string" && source.length <= 100 ? source.split(",").map((s) => s.trim()) : [];
  const proxyFlags = PROXY_FLAGS.filter((flag) => tokens.includes(flag));
  return {
    ip,
    ipHeader: ip ? ipHeader : null,
    ipSource: ip ? (vercel ? "Vercel" as const : "socket" as const) : null,
    ...(proxyFlags.length ? { proxyFlags } : {}),
    ...captureLocation(header, located),
  };
}
