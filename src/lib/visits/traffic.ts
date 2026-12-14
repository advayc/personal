// Only a successful check against the agent's own published ranges sets these kinds.
const VERIFIED_AI_LABELS = {
  gptbot: "verified OpenAI GPTBot",
  oai_search: "verified OpenAI search crawler",
  oai_ads: "verified OpenAI ads crawler",
  chatgpt_user: "verified ChatGPT user-triggered fetch",
  perplexitybot: "verified Perplexity search crawler",
  perplexity_user: "verified Perplexity user-triggered fetch",
} as const;

function isVerifiedAi(value: string | undefined): value is keyof typeof VERIFIED_AI_LABELS {
  return typeof value === "string" && Object.hasOwn(VERIFIED_AI_LABELS, value);
}

export const TRAFFIC_LABELS = {
  interaction: "browser interaction",
  browser: "browser view",
  webdriver: "reported WebDriver",
  preview: "link preview user agent",
  bot: "bot-like request",
  google: "verified Google crawler",
  google_inspection: "verified Google inspection",
  google_fetcher: "verified Google fetcher",
  bing: "verified Bing crawler",
  ...VERIFIED_AI_LABELS,
  unconfirmed: "missing browser evidence",
  legacy_browser: "earlier browser user agent only",
  legacy: "unclassified earlier view",
} as const;

export type TrafficKind = keyof typeof TRAFFIC_LABELS;

export function trafficOf(visit: { traffic?: string }): TrafficKind {
  if (isVerifiedAi(visit.traffic)) return visit.traffic;
  switch (visit.traffic) {
    case "interaction":
    case "browser":
    case "webdriver":
    case "preview":
    case "unconfirmed":
    case "bot":
    case "google":
    case "google_inspection":
    case "google_fetcher":
    case "bing":
      return visit.traffic;
    case "likely_bot":
      return "bot";
    default:
      return "legacy";
  }
}

// the tracker sends both booleans on every initial view.
export function browserTraffic(value: unknown) {
  if (!value || typeof value !== "object") return "unconfirmed";
  const signals = value as Record<string, unknown>;
  if (signals.webdriver === true) return "webdriver";
  if (signals.webdriver !== false || typeof signals.interacted !== "boolean") return "unconfirmed";
  return signals.interacted === true ? "interaction" : "browser";
}

export function isLinkPreview(agent: string) {
  return /(?:^|[\s(;])(?:Slackbot-LinkExpanding|Discordbot|LinkedInBot|Twitterbot|facebookexternalhit|TelegramBot|SkypeUriPreview|MicrosoftPreview|Bluesky Cardyb|Embedly|Iframely)(?=[\s/);]|$)/i.test(agent)
    || /^WhatsApp\/\d+(?:\.\d+)+(?: [ai])?$/i.test(agent);
}

export function isAutomationTraffic(kind: TrafficKind | undefined) {
  return kind === "bot" || kind === "preview" || kind === "webdriver" || kind === "google" || kind === "google_inspection"
    || kind === "google_fetcher" || kind === "bing" || isVerifiedAi(kind);
}

export function dashboardTraffic(visit: { traffic?: string; agent?: string | null }, reportedAutomation: (agent: string) => boolean): TrafficKind {
  const kind = trafficOf(visit);
  if (!visit.agent || (isAutomationTraffic(kind) && kind !== "bot")) return kind;
  if (isLinkPreview(visit.agent)) return "preview";
  if (reportedAutomation(visit.agent)) return "bot";
  if (kind !== "legacy") return kind;
  // older rows lack the visible-page signal sent by the current tracker.
  return /(?:Firefox|Chrome|Chromium|Safari|Edg|OPR|MSIE)\/\d|Trident\/\d|AppleWebKit\/\d.*\bMobile\//i.test(visit.agent)
    ? "legacy_browser"
    : "legacy";
}

export function trafficGroup(kind: TrafficKind) {
  if (isAutomationTraffic(kind)) return "automation";
  return kind === "browser" || kind === "interaction" ? "browser" : "unknown";
}

export const TRAFFIC_FILTER_LABELS = {
  browser: "browser views", interaction: "reported input", automation: "automated",
  preview: "link previews", verified_ai: "verified AI requests", unknown: "unknown", all: "all traffic",
} as const;

export function matchesTraffic(kind: TrafficKind, filter = "browser") {
  if (filter === "verified_ai") return isVerifiedAi(kind);
  return filter === "all" || filter === trafficGroup(kind) || filter === kind;
}
