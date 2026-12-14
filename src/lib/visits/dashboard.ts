import { addressKey } from "./adminAuth.ts";
import { breakdownKeys, filterHref, type BreakdownKey, type Filters, type FilterKey } from "./filters.ts";
import { isPublicAddress, lookupAddress } from "./ipAddress.ts";
import type { NetworkDirectory } from "./networkDirectory";
import { reportedAutomation } from "./requestTraffic.ts";
import { visitUuid, type Visit } from "./shared.ts";
import { referringOrganization, sourceOf } from "./source.ts";
import { TRAFFIC_FILTER_LABELS, TRAFFIC_LABELS, dashboardTraffic, matchesTraffic, trafficGroup, type TrafficKind } from "./traffic.ts";

const ZONE = "America/Toronto";
const DAY = 86_400_000;
const MAX_RECENT = 25;
const MAX_ROWS = 6;
const countries = new Intl.DisplayNames(["en-CA"], { type: "region" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, weekday: "short", month: "short", day: "numeric" });
const clock = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const timeOf = (at: number) => clock.format(at).toLowerCase().replace(/\s/g, " ");

function placeOf(visit: Visit, includeRegion = true) {
  const country = visit.country && /^[A-Z]{2}$/.test(visit.country) ? countries.of(visit.country) : null;
  return [visit.city, includeRegion && visit.region, country].filter(Boolean).join(", ") || "unknown";
}

function entryOf(visit: Visit) {
  const attribution = sourceOf(visit);
  const company = referringOrganization(visit);
  return {
    source: attribution.label,
    sourceKey: attribution.key,
    evidence: attribution.evidence,
    referrer: visit.referrer ? visit.referrer + (visit.referrerPath ?? "") : null,
    landing: visit.path,
    ref: visit.refTag ?? null,
    campaign: visit.utmCampaign ?? null,
    utmSource: visit.utmSource ?? null,
    utmMedium: visit.utmMedium ?? null,
    organization: company?.label ?? null,
    organizationVia: company?.via ?? null,
  };
}

type Entry = ReturnType<typeof entryOf>;
type Tab = {
  paths: string[];
  previous: Entry | null;
  byPath: Map<string, Entry | null>;
  documents: Map<string, Visit>;
  views: Map<string, { entry: Entry | null; position: number }>;
};
type Network = ReturnType<NetworkDirectory["lookup"]>;
type Connection = { publicIp: boolean; key: string; network: Network; count: number };

function isArrival(visit: Visit) {
  return !visit.internal && (!visit.navigation || visit.navigation === "navigate");
}

function getEntry(visit: Visit, tab: Tab | undefined) {
  if (isArrival(visit)) return entryOf(visit);
  if (!tab) return null;
  if (visit.documentViewId && (visit.navigation === "restore" || visit.navigation === "spa")) {
    return tab.views.get(visit.documentViewId)?.entry ?? null;
  }
  // Restoring a page can replay a stale document.referrer or an old tagged URL.
  if (visit.navigation === "reload" && tab.paths.at(-1) === visit.path) return tab.previous;
  if (visit.navigation === "restore" || visit.navigation === "back_forward" || visit.navigation === "reload") return tab.byPath.get(visit.path) ?? null;
  return tab.previous;
}

function rememberView(visit: Visit, tab: Tab) {
  const existing = tab.views.get(visit.id);
  if (existing) return existing;
  const entry = getEntry(visit, tab);
  tab.previous = entry;
  // Without a document pointer, two arrivals at the same URL make a history traversal ambiguous.
  const ambiguous = tab.byPath.has(visit.path) && tab.byPath.get(visit.path) !== entry;
  tab.byPath.set(visit.path, ambiguous ? null : entry);
  const view = { entry, position: tab.paths.push(visit.path) };
  tab.views.set(visit.id, view);
  return view;
}

// Resolve each entry before applying any filters. Only the tab ID joins browser views, never the IP.
function classify(records: Visit[], directory: NetworkDirectory | null, secret: string) {
  const tabs = new Map<string, Tab>();
  const connections = new Map<string, Connection>();
  const automation = new Map<string, boolean>();
  function isAutomated(agent: string) {
    if (!automation.has(agent)) automation.set(agent, reportedAutomation(agent));
    return automation.get(agent)!;
  }
  // Index each document’s first view. A retry can reach the store after a subsequent page in the same document.
  const ordered = records.slice().reverse().map((visit) => {
    const trafficKind = dashboardTraffic(visit, isAutomated);
    const sessionId = trafficGroup(trafficKind) === "browser" ? visitUuid(visit.sessionId) : null;
    const tab: Tab | undefined = sessionId ? tabs.get(sessionId) ?? { paths: [], previous: null, byPath: new Map(), documents: new Map(), views: new Map() } : undefined;
    if (tab && sessionId) {
      tabs.set(sessionId, tab);
      if (!visit.documentViewId) tab.documents.set(visit.id, visit);
    }
    return { visit, sessionId, trafficKind, tab };
  });
  return ordered.map(({ visit, sessionId, trafficKind, tab }) => {
    if (tab && visit.documentViewId) {
      const first = tab.documents.get(visit.documentViewId);
      if (first) rememberView(first, tab);
    }
    const { entry, position } = tab ? rememberView(visit, tab) : { entry: getEntry(visit, tab), position: null };
    const ip = lookupAddress(visit.ip);
    let connection = ip ? connections.get(ip) : undefined;
    if (ip) {
      if (!connection) {
        const publicIp = isPublicAddress(ip);
        connection = { key: addressKey(ip, secret), publicIp, network: publicIp ? directory?.lookup(ip) ?? null : null, count: 0 };
        connections.set(ip, connection);
      }
      connection.count++;
    }
    const route = connection?.network;
    const flags = visit.proxyFlags ?? [];
    const proxy = flags.includes("tor") ? "Tor exit" : flags.includes("vpn") ? "VPN" : flags.length ? "Proxy" : null;
    const network = route?.operator ?? (route?.asn ? `AS${route.asn}` : null);
    return {
      ...visit, ip, sessionId,
      tab, position,
      connection, entry, network,
      type: proxy ?? route?.type ?? null,
      asn: route?.asn ?? null,
      source: entry?.source ?? "entry unavailable",
      sourceKey: entry?.sourceKey ?? "unknown",
      landing: entry?.landing ?? null,
      ref: entry?.ref ?? null,
      campaign: entry?.campaign ?? null,
      organization: entry?.organization ?? null,
      place: placeOf(visit),
      page: visit.path,
      trafficKind,
      trafficLabel: !visit.traffic && (trafficKind === "bot" || trafficKind === "preview")
        ? `${TRAFFIC_LABELS[trafficKind]} (earlier user agent)` : TRAFFIC_LABELS[trafficKind],
    };
  }).reverse();
}
type ClassifiedVisit = ReturnType<typeof classify>[number];

function recentView({ tab, connection, ...visit }: ClassifiedVisit) {
  const position = visit.position ?? 1;
  const start = Math.max(0, Math.min(position - 4, (tab?.paths.length ?? 0) - 7));
  return {
    ...visit,
    iso: new Date(visit.at).toISOString(),
    time: timeOf(visit.at),
    address: connection?.key ?? null,
    addressViews: connection?.count ?? 0,
    publicIp: connection?.publicIp ?? false,
    networkSource: connection?.network?.source ?? null,
    privateRelay: connection?.network?.type === "iCloud Private Relay",
    alternateAsn: connection?.network?.alternateAsn ?? null,
    journey: tab ? { count: tab.paths.length, start, paths: tab.paths.slice(start, start + 7) } : null,
  };
}

export type RecentVisit = ReturnType<typeof recentView>;
export type Row = { label: string; icon: string | null; count: number; arrivals: number; share: number; active: boolean };
type Day = { label: string; visits: RecentVisit[] };

function matchesSearch(visit: ClassifiedVisit, query: string) {
  const fields = [visit.network, visit.type, visit.asn && `AS${visit.asn}`, visit.organization, visit.ref,
    visit.entry?.referrer, visit.entry?.utmSource, visit.entry?.utmMedium, visit.campaign, visit.source, visit.path,
    visit.landing, visit.place, visit.country, visit.referrer, visit.trafficLabel];
  return fields.some((value) => value && value.toLowerCase().includes(query));
}

function breakdown(visits: ClassifiedVisit[], key: BreakdownKey, selected?: string): Row[] {
  const counts = new Map<string, { count: number; icon: string | null; entries: Set<Entry> }>();
  for (const visit of visits) {
    const label = visit[key];
    if (!label) continue;
    let row = counts.get(label);
    if (!row) {
      row = { count: 0, icon: key === "source" ? visit.sourceKey : key === "place" ? visit.country : null, entries: new Set() };
      counts.set(label, row);
    }
    row.count++;
    if (visit.entry) row.entries.add(visit.entry);
  }
  const rows = [...counts].sort(([a, x], [b, y]) => y.count - x.count || a.localeCompare(b));
  const top = rows[0]?.[1].count ?? 1;
  const shown = key === "type" ? rows : rows.slice(0, MAX_ROWS);
  if (selected && counts.has(selected) && !shown.some(([label]) => label === selected)) shown.push([selected, counts.get(selected)!]);
  return shown.map(([label, { icon, count, entries }]) => ({ label, icon, count, arrivals: entries.size, share: count / top, active: label === selected }));
}

export function buildDashboard(records: Visit[], filters: Filters, now: number, after: string | null, directory: NetworkDirectory | null, secret: string) {
  const visits = classify(records, directory, secret);
  const todayKey = dayKey.format(now);
  const yesterday = new Date(todayKey + "T12:00:00Z");
  const yesterdayKey = dayKey.format(yesterday.getTime() - DAY);
  const since = now - (filters.period === "24h" ? 1 : filters.period === "7d" ? 7 : 30) * DAY;
  const search = filters.q?.toLowerCase();
  const candidates = visits.filter((v) => v.at >= since && (!filters.session || v.sessionId === filters.session)
    && (!filters.address || v.connection?.key === filters.address) && (!search || matchesSearch(v, search)));

  // Count siblings against the other selected dimensions. Send only the leading rows to the browser.
  const selected = breakdownKeys.filter((key) => filters[key]);
  function matches(v: ClassifiedVisit, skip?: BreakdownKey) {
    return selected.every((key) => key === skip || v[key] === filters[key]
      || (key === "place" && placeOf(v, false) === filters.place));
  }
  const trafficRows = candidates.filter((visit) => matches(visit));
  const byTraffic = candidates.filter((v) => matchesTraffic(v.trafficKind, filters.traffic));
  const filtered = byTraffic.filter((v) => matches(v));
  const reports = {} as Record<BreakdownKey, Row[]>;
  for (const key of breakdownKeys) {
    const rows = filters[key] ? byTraffic.filter((v) => matches(v, key)) : filtered;
    reports[key] = breakdown(rows, key, filters[key]);
  }
  const browserRows = filtered.filter((v) => trafficGroup(v.trafficKind) === "browser");
  const sessionIds = browserRows.map((v) => v.sessionId).filter(Boolean);
  const start = after ? filtered.findIndex((v) => v.id === after) + 1 : 0;
  const visible = filtered.slice(start, start + MAX_RECENT);
  const days: Day[] = [];
  for (const visit of visible) {
    const key = dayKey.format(visit.at);
    const label = key === todayKey ? "today" : key === yesterdayKey ? "yesterday" : dayLabel.format(visit.at).toLowerCase();
    if (days.at(-1)?.label !== label) days.push({ label, visits: [] });
    days.at(-1)!.visits.push(recentView(visit));
  }

  const options = Object.entries<string>(TRAFFIC_FILTER_LABELS);
  const current = filters.traffic ?? "browser";
  if (!Object.hasOwn(TRAFFIC_FILTER_LABELS, current) && Object.hasOwn(TRAFFIC_LABELS, current)) {
    options.push([current, TRAFFIC_LABELS[current as TrafficKind]]);
  }
  const active = (Object.keys(filters) as FilterKey[]).filter((key) => key !== "traffic" && key !== "period").map((key) => ({
    key,
    label: key === "session" ? "tab session" : key === "address" ? "same IP" : filters[key]!,
    clear: filterHref(filters, { [key]: null }),
  }));
  return {
    filters,
    total: filtered.length,
    today: filtered.filter((v) => dayKey.format(v.at) === todayKey).length,
    browserViews: browserRows.length,
    arrivals: new Set(browserRows.map((v) => v.entry).filter(Boolean)).size,
    interactions: browserRows.filter((v) => v.trafficKind === "interaction").length,
    sessions: new Set(sessionIds).size,
    sessionViews: sessionIds.length,
    networks: new Set(filtered.map((v) => v.network).filter(Boolean)).size,
    knownSources: filtered.filter((v) => v.sourceKey !== "unknown").length,
    publicIps: filtered.filter((v) => v.connection?.publicIp).length,
    withNetwork: filtered.filter((v) => v.network).length,
    reports,
    networkEdition: directory?.edition ?? null,
    typeEdition: directory?.typeEdition ?? null,
    relayEdition: directory?.relayEdition ?? null,
    days,
    older: start + visible.length < filtered.length ? filterHref(filters, { after: visible.at(-1)?.id }) : null,
    newest: after ? filterHref(filters) : null,
    active,
    trafficLinks: options.map(([value, label]) => ({
      label, count: trafficRows.filter((visit) => matchesTraffic(visit.trafficKind, value)).length,
      href: filterHref(filters, { traffic: value === "browser" ? null : value }),
      active: value === current,
    })),
    clearFiltersHref: filterHref({ traffic: filters.traffic, period: filters.period }),
    updated: timeOf(now),
  };
}
export type Dashboard = ReturnType<typeof buildDashboard>;
