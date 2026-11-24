import type { TrafficKind } from "./traffic";

export const ADMIN_PATH = "/admin";
export const ADMIN_ACTIONS = "/api/visits/admin";
export const COLLECT_PATH = "/api/visits/collect";
export const LOOKUP_PATH = "/api/visits/lookup";

/** Read in the browser before starting any analytics or incrementing the public counter. */
export function browserOptsOut() {
  const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
  return privacy.globalPrivacyControl === true || privacy.doNotTrack === "1";
}

const PORTFOLIO_HOSTS = new Set([
  "advay.ca", "www.advay.ca", "advayc.ca", "www.advayc.ca", "advayc.vercel.app", "localhost", "127.0.0.1",
]);
const ANDROID_REFERRER = /^android-app:\/\/[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;

export function isPortfolioPage(path: unknown): path is string {
  return typeof path === "string" && /^\/(?:projects(?:\/[a-z0-9-]{1,100})?|writing(?:\/[a-z0-9-]{1,100})?|systems|machines|archive|versions\/[12])?\/?$/.test(path) && !path.startsWith("//");
}

function webHost(value: string) {
  if (/[^a-zA-Z0-9.-]/.test(value)) return null;
  const host = value.toLowerCase().replace(/\.$/, "");
  return host.length <= 253 && host.split(".").every((label) =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ? host : null;
}

/** Normalize the server's HTTP Host header. Only DNS hostnames and IPv4 are relevant to site attribution. */
export function requestHostname(authority: unknown) {
  if (typeof authority !== "string" || authority.length > 260) return null;
  const match = /^([a-z0-9.-]+)(?::\d{1,5})?$/i.exec(authority);
  return match ? webHost(match[1]) : null;
}

function isPortfolioHost(host: string, siteHost: string) {
  return host === webHost(siteHost) || PORTFOLIO_HOSTS.has(host);
}

/** Accept a web hostname or a scheme-tagged Android package ID, with no URL components. */
export function referringDomain(value: unknown, siteHost: string) {
  if (typeof value !== "string" || value.length > 254 || value !== value.trim()) return null;
  if (ANDROID_REFERRER.test(value)) return value;
  const host = webHost(value);
  return host && !isPortfolioHost(host, siteHost) ? host : null;
}

export function landingReferrerEvidence(value: string, siteHost: string) {
  if (!value) return {};
  try {
    const from = new URL(value);
    if (from.protocol === "android-app:") {
      if (from.username || from.password || from.port) return {};
      const referrer = referringDomain(`android-app://${from.hostname}`, siteHost);
      return referrer ? { referrer } : {};
    }
    if (from.protocol !== "https:" && from.protocol !== "http:") return {};
    const host = webHost(from.hostname);
    if (!host) return {};
    if (isPortfolioHost(host, siteHost)) {
      return { internal: true, previousPath: isPortfolioPage(from.pathname) ? from.pathname : null };
    }
    return { referrer: host, referrerPath: publicReferrerPath(host, from.pathname) };
  } catch {
    return {};
  }
}

/** A `utm_source` or `ref` value that the linking site put in the URL itself. */
export function campaignTag(value: unknown) {
  if (typeof value !== "string") return null;
  const tag = value.trim();
  return /^[a-z0-9][a-z0-9._-]{0,39}$/i.test(tag) ? tag : null;
}

export interface Visit {
  id: string;
  at: number;
  path: string;
  requestedHost?: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  referrer: string | null;
  tag?: string | null;
  utmSource?: string | null;
  refTag?: string | null;
  referrerPath?: string | null;
  internal?: boolean;
  previousPath?: string | null;
  ip?: string | null;
  ipSource?: "Vercel" | "socket" | null;
  agent?: string | null;
  traffic?: Exclude<TrafficKind, "legacy">;
}

/** Only public social permalink shapes. Never store a referrer's query or fragment. */
export function publicReferrerPath(host: string | null, path: unknown) {
  if (!host || typeof path !== "string" || path.length > 240) return null;
  if (/(^|\.)linkedin\.com$/.test(host) && /^\/(?:in|company|posts|feed\/update)\/[\w:-]+\/?$/.test(path)) return path;
  if (/^(?:www\.)?github\.com$/.test(host) && /^\/[\w-]+(?:\/[\w.-]+(?:\/(?:issues|pull)\/\d+)?)?\/?$/.test(path)) return path;
  if (/^(?:www\.)?(?:x|twitter)\.com$/.test(host) && /^\/\w+\/status\/\d+\/?$/.test(path)) return path;
  if (/^(?:www\.)?instagram\.com$/.test(host) && /^\/(?:p|reel)\/[\w-]+\/?$/.test(path)) return path;
  return null;
}
