import { ADMIN_PATH, visitUuid } from "./shared.ts";
import { TRAFFIC_FILTER_LABELS, TRAFFIC_LABELS } from "./traffic.ts";

export const BREAKDOWNS = {
  source: "entry sources",
  network: "network operators",
  type: "network types",
  organization: "company referrals",
  business: "business networks",
  ref: "shared links",
  campaign: "campaigns",
  landing: "entry pages",
  page: "pages viewed",
  place: "places",
} as const;

export type BreakdownKey = keyof typeof BREAKDOWNS;
export const breakdownKeys = Object.keys(BREAKDOWNS) as BreakdownKey[];
export const filterKeys = [...breakdownKeys, "session", "address", "q", "traffic", "period", "section", "geo"] as const;
export type FilterKey = (typeof filterKeys)[number];
export type Filters = Partial<Record<FilterKey, string>>;

export function reportSection(filters: Filters) {
  const { section, organization, business, ref, campaign, landing, page, place } = filters;
  if (section === "origins" || section === "companies" || section === "places") return section;
  if (organization || business || ref || campaign) return "companies";
  return landing || page || place || filters.geo ? "places" : "origins";
}

export function readFilters(params: Record<string, unknown>) {
  const filters: Filters = {};
  for (const key of filterKeys) {
    const value = params[key];
    if (typeof value !== "string" || !value.trim() || value.length > 300 || /[\p{Cc}]/u.test(value)) continue;
    if (key === "session") {
      const id = visitUuid(value);
      if (id) filters.session = id;
      continue;
    }
    if (key === "address" && !/^[a-f0-9]{32}$/.test(value)) continue;
    if (key === "traffic" && !Object.hasOwn(TRAFFIC_FILTER_LABELS, value) && !Object.hasOwn(TRAFFIC_LABELS, value)) continue;
    if (key === "period" && value !== "24h" && value !== "7d") continue;
    if (key === "section" && value !== "origins" && value !== "companies" && value !== "places") continue;
    if (key === "geo" && value !== "dbip") continue;
    filters[key] = key === "q" ? value.trim().slice(0, 100) : value;
  }
  return filters;
}

export function filterHref(filters: Filters, changes: Partial<Record<FilterKey | "after", string | null>> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...changes })) {
    if (value) params.set(key, value);
  }
  return params.size ? `${ADMIN_PATH}?${params}` : ADMIN_PATH;
}
