export const TRAFFIC_LABELS = {
  interaction: "browser interaction",
  browser: "browser view",
  webdriver: "reported WebDriver",
  bot: "bot-like request",
  google: "verified Google crawler",
  google_inspection: "verified Google inspection",
  google_fetcher: "verified Google fetcher",
  bing: "verified Bing crawler",
  legacy: "unclassified earlier view",
} as const;

export type TrafficKind = keyof typeof TRAFFIC_LABELS;

export function trafficOf(visit: { traffic?: string }): TrafficKind {
  switch (visit.traffic) {
    case "interaction":
    case "browser":
    case "webdriver":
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

/** Browser-side evidence only. Known crawlers are classified in middleware, not here. */
export function browserTraffic(value: unknown) {
  if (!value || typeof value !== "object") return "browser";
  const signals = value as Record<string, unknown>;
  if (signals.webdriver === true) return "webdriver";
  return signals.interacted === true ? "interaction" : "browser";
}

export function isAutomationTraffic(kind: TrafficKind | undefined) {
  return kind === "bot" || kind === "webdriver" || kind === "google" || kind === "google_inspection"
    || kind === "google_fetcher" || kind === "bing";
}
