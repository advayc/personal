import type { TrafficKind } from "./traffic";

export const ADMIN_PATH = "/admin";
export const ADMIN_ACTIONS = "/api/visits/admin";
export const COLLECT_PATH = "/api/visits/collect";
export const LOOKUP_PATH = "/api/visits/lookup";
export const PROXY_FLAGS = ["tor", "vpn", "proxy", "res-proxy"] as const;
export const NAVIGATION_LABELS = {
  navigate: "Document opened",
  reload: "Page reloaded",
  back_forward: "Browser history",
  restore: "Restored from back/forward cache",
  spa: "On-site page change",
} as const;
export type NavigationKind = keyof typeof NAVIGATION_LABELS;

export function navigationKind(value: unknown) {
  return typeof value === "string" && Object.hasOwn(NAVIGATION_LABELS, value) ? value as NavigationKind : null;
}
const UUID_V4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function visitUuid(value: unknown) {
  return typeof value === "string" && UUID_V4.test(value) ? value.toLowerCase() : null;
}

export function tabSequence(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 1_000_000 ? value : null;
}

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
  if (!value || value.length > 8192) return {};
  try {
    const from = new URL(value);
    if (from.username || from.password) return {};
    if (from.protocol === "android-app:") {
      if (from.port) return {};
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

/** A short campaign tag that the linking site put in the URL itself. */
export function campaignTag(value: unknown) {
  if (typeof value !== "string") return null;
  const tag = value.trim();
  return /^[a-z0-9][a-z0-9._-]{0,39}$/i.test(tag) ? tag : null;
}

const CLICK_MARKERS = ["gclid", "msclkid", "fbclid", "li_fat_id", "ttclid", "twclid", "gbraid", "wbraid"] as const;
type ClickMarker = (typeof CLICK_MARKERS)[number];

export function clickMarker(value: unknown): ClickMarker | null {
  return CLICK_MARKERS.find((marker) => value === marker) ?? null;
}

/** Retain only the name of an unambiguous click marker. Its value is a tracking identifier. */
export function landingCampaignEvidence(params: URLSearchParams) {
  const markers = CLICK_MARKERS.filter((marker) => /\S/.test(params.get(marker) ?? ""));
  const read = (key: string) => params.getAll(key).length === 1 ? campaignTag(params.get(key)) : null;
  const utmCampaign = read("utm_campaign");
  return {
    utmSource: read("utm_source"),
    utmMedium: read("utm_medium"),
    ...(utmCampaign ? { utmCampaign } : {}),
    refTag: read("ref"),
    clickMarker: markers.length === 1 ? markers[0] : null,
  };
}

export interface Visit {
  id: string;
  sessionId?: string | null;
  sequence?: number;
  documentViewId?: string | null;
  navigation?: NavigationKind | null;
  at: number;
  path: string;
  requestedHost?: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  captureCoordinates?: { latitude: number; longitude: number } | null;
  captureTimeZone?: string | null;
  referrer: string | null;
  tag?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  refTag?: string | null;
  clickMarker?: ClickMarker | null;
  referrerPath?: string | null;
  referrerVia?: "request";
  internal?: boolean;
  previousPath?: string | null;
  ip?: string | null;
  ipSource?: "Vercel" | "socket" | null;
  ipHeader?: "x-vercel-forwarded-for" | "x-forwarded-for" | "socket" | null;
  proxyFlags?: (typeof PROXY_FLAGS)[number][];
  agent?: string | null;
  traffic?: Exclude<TrafficKind, "legacy">;
}

/** Public job boards use a tenant slug. Discard job IDs, application paths and query strings. */
export function jobBoardSlug(host: string, path: string) {
  if (!/^(?:(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io|jobs(?:\.eu)?\.lever\.co|jobs\.ashbyhq\.com|jobs\.smartrecruiters\.com)$/.test(host)) return null;
  const slug = /^\/([a-z][a-z0-9_-]{0,59})(?:\/|$)/i.exec(path)?.[1];
  return slug && !/^(?:account|admin|api|apply|applications?|candidates?|embed|jobs?|login|oauth|password|profile|search|settings|users?)$/i.test(slug)
    ? slug : null;
}

/** Only public social permalinks and job-board names. Never store a referrer's query or fragment. */
export function publicReferrerPath(host: string | null, path: unknown) {
  if (!host || typeof path !== "string" || path.length > 240) return null;
  const board = jobBoardSlug(host, path);
  if (board) return "/" + board;
  if (/(^|\.)linkedin\.com$/.test(host) && /^\/(?:in|company|posts|feed\/update)\/[\w:-]+\/?$/.test(path)) return path;
  if (/^(?:www\.)?github\.com$/.test(host) && /^\/[\w-]+(?:\/[\w.-]+(?:\/(?:issues|pull)\/\d+)?)?\/?$/.test(path)) return path;
  if (/^(?:www\.)?(?:x|twitter)\.com$/.test(host) && /^\/\w+\/status\/\d+\/?$/.test(path)) return path;
  if (/^(?:www\.)?instagram\.com$/.test(host) && /^\/(?:p|reel)\/[\w-]+\/?$/.test(path)) return path;
  if (/^(?:www\.|old\.|np\.)?reddit\.com$/.test(host) && /^\/r\/[\w]+\/comments\/[a-z0-9]+(?:\/[\w-]+)?\/?$/i.test(path)) return path;
  if (/^(?:www\.|m\.)?tiktok\.com$/.test(host) && /^\/@[\w.]+\/video\/\d+\/?$/.test(path)) return path;
  if (/^(?:www\.)?bsky\.app$/.test(host) && /^\/profile\/[\w.:-]+\/post\/[a-z0-9]+\/?$/i.test(path)) return path;
  if (/^(?:www\.|m\.)?youtube\.com$/.test(host) && /^\/(?:shorts|live)\/[\w-]{11}\/?$/.test(path)) return path;
  if (host === "youtu.be" && /^\/[\w-]{11}\/?$/.test(path)) return path;
  return null;
}
