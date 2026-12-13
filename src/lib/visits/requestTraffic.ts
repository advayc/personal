import { BlockList, isIP } from "node:net";
import { isbot } from "isbot";
import { isLinkPreview } from "./traffic.ts";

const GOOGLE_RANGES = "https://developers.google.com/static/crawling/ipranges/";
// Product feeds can overlap. Match a complete, versioned token before consulting its own feed.
const versionedAgent = (name: string) => new RegExp(`(?:^|[ (;])${name}/\\d+(?:\\.\\d+)*(?=$|[ ;)])`, "i");
const CRAWLER_FEEDS = [
  {
    kind: "google_inspection",
    url: `${GOOGLE_RANGES}common-crawlers.json`,
    agent: /(?:^|[ (;])Google-InspectionTool\/[\d.]+(?=$|[ ;)])/i,
  },
  {
    kind: "google",
    url: `${GOOGLE_RANGES}common-crawlers.json`,
    agent: /(?:^|[ (;])(?:Googlebot(?:-Image|-Video)?\/[\d.]+|Storebot-Google\/[\d.]+|GoogleOther(?:-Image\/[\d.]+|-Video\/[\d.]+)?|Google-CloudVertexBot)(?=$|[ ;)])/i,
  },
  {
    kind: "google",
    url: `${GOOGLE_RANGES}special-crawlers.json`,
    agent: /(?:^|[ (;])(?:AdsBot-Google(?:-Mobile(?:-Apps)?)?|Mediapartners-Google(?:\/[\d.]+)?|Google-Safety|PlayStore-Google)(?=$|[ ;)])/i,
  },
  {
    kind: "google_fetcher",
    url: `${GOOGLE_RANGES}user-triggered-fetchers-google.json`,
    agent: /(?:^|[ (;])(?:Google-Site-Verification\/[\d.]+|GoogleMessages|Google Web Preview|Google-Read-Aloud|Google-GeminiNotebook)(?=$|[ ;)])/i,
  },
  {
    kind: "google_fetcher",
    url: `${GOOGLE_RANGES}user-triggered-agents.json`,
    agent: /(?:^|[ (;])Google-Agent(?=$|[ ;)])/i,
  },
  {
    kind: "bing",
    url: "https://www.bing.com/toolbox/bingbot.json",
    agent: /(?:^|[ (;])(?:bingbot|msnbot)\/[\d.]+(?=$|[ ;)])/i,
  },
  { kind: "gptbot", url: "https://openai.com/gptbot.json", agent: versionedAgent("GPTBot") },
  { kind: "oai_search", url: "https://openai.com/searchbot.json", agent: versionedAgent("OAI-SearchBot") },
  { kind: "oai_ads", url: "https://openai.com/adsbot.json", agent: versionedAgent("OAI-AdsBot") },
  { kind: "chatgpt_user", url: "https://openai.com/chatgpt-user.json", agent: versionedAgent("ChatGPT-User") },
  { kind: "perplexitybot", url: "https://www.perplexity.ai/perplexitybot.json", agent: versionedAgent("PerplexityBot") },
  { kind: "perplexity_user", url: "https://www.perplexity.ai/perplexity-user.json", agent: versionedAgent("Perplexity-User") },
] as const;

// These signatures establish reported automation, but lack a matching provider-owned feed here.
const OTHER_AUTOMATION = /(?:^|[ (;])(?:MicrosoftPreview\/\d[\d.]*|BingVideoPreview\/\d[\d.]*|AdIdxBot\/\d[\d.]*|AppEngine-Google|Google-Apps-Script|Google-Cloud-Tasks|GoogleDocs|Chrome-Lighthouse)(?=$|[ ;)])/i;
const REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
type FeedCache = { refreshAt: number; ranges: Promise<BlockList | null> };
const rangeCache = new Map<string, FeedCache>();

async function loadRanges(url: string) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(1500) });
  if (!response.ok) {
    await response.body?.cancel();
    return null;
  }
  const { prefixes } = await response.json();
  if (!Array.isArray(prefixes) || !prefixes.length) return null;

  const ranges = new BlockList();
  for (const prefix of prefixes) {
    if (prefix?.ipv4Prefix !== undefined && prefix?.ipv6Prefix !== undefined) return null;
    const cidr = prefix?.ipv4Prefix ?? prefix?.ipv6Prefix;
    const match = typeof cidr === "string" && /^([a-f\d:.]+)\/([1-9]\d{0,2})$/i.exec(cidr);
    if (!match) return null;
    const [, address, bits] = match;
    const family = prefix.ipv4Prefix !== undefined ? 4 : 6;
    if (isIP(address) !== family || Number(bits) > (family === 6 ? 128 : 32)) return null;
    ranges.addSubnet(address, Number(bits), family === 6 ? "ipv6" : "ipv4");
  }
  return ranges;
}

function crawlerRanges(url: string) {
  const cached = rangeCache.get(url);
  if (cached && Date.now() < cached.refreshAt) return cached.ranges;

  const entry: FeedCache = {
    refreshAt: Infinity,
    ranges: loadRanges(url).catch(() => null).then((ranges) => {
      entry.refreshAt = Date.now() + (ranges ? REFRESH_MS : RETRY_MS);
      return ranges;
    }),
  };
  rangeCache.set(url, entry);
  return entry.ranges;
}

/** Verify the claimed crawler against a specific provider's public CIDRs using a trusted client IP. */
export async function verifiedCrawlerTraffic(agent: string, ip: string | null) {
  if (!ip || ip.includes("%") || isLinkPreview(agent) || OTHER_AUTOMATION.test(agent)) return null;
  const family = isIP(ip);
  if (!family) return null;
  const claims = CRAWLER_FEEDS.filter(({ agent: signature }) => signature.test(agent));
  if (claims.length !== 1) return null;
  const [feed] = claims;
  const ranges = await crawlerRanges(feed.url);
  return ranges?.check(ip, family === 6 ? "ipv6" : "ipv4") ? feed.kind : null;
}

export async function isVerifiedGoogleCrawler(agent: string, ip: string | null) {
  const kind = await verifiedCrawlerTraffic(agent, ip);
  return kind === "google" || kind === "google_inspection";
}

export function reportedAutomation(agent: string) {
  return Boolean(agent.trim()) && (isbot(agent) || isLinkPreview(agent) || OTHER_AUTOMATION.test(agent)
    || CRAWLER_FEEDS.some(({ agent: signature }) => signature.test(agent)));
}

export function isDocumentRequest(method: string, headers: Headers) {
  const destination = headers.get("sec-fetch-dest");
  const purpose = [headers.get("sec-purpose"), headers.get("purpose"), headers.get("x-moz")].join(" ");
  const accept = headers.get("accept");
  return method === "GET"
    && (!destination || destination === "document")
    && (!accept || /text\/html|application\/xhtml\+xml|\*\/\*/i.test(accept))
    && !/prefetch|prerender/i.test(purpose)
    && !headers.has("next-router-prefetch")
    && !headers.has("next-router-segment-prefetch")
    && !headers.has("x-middleware-prefetch")
    && !headers.has("x-nextjs-data")
    && !headers.has("rsc");
}
