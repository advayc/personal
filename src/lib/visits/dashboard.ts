import { addressKey } from "./adminAuth.ts";
import { breakdownKeys, filterHref, reportSection, type BreakdownKey, type Filters, type FilterKey } from "./filters.ts";
import { isPublicAddress, lookupAddress } from "./ipAddress.ts";
import { captureEstimate, locationLabel } from "./locationEvidence.ts";
import type { CityDirectory } from "./localCity";
import type { NetworkDirectory } from "./networkDirectory";
import { reportedAutomation } from "./requestTraffic.ts";
import { tabSequence, visitUuid, type Visit } from "./shared.ts";
import { referringOrganization, sourceOf } from "./source.ts";
import { TRAFFIC_FILTER_LABELS, TRAFFIC_LABELS, dashboardTraffic, matchesTraffic, trafficGroup, type TrafficKind } from "./traffic.ts";

const ZONE = "America/Toronto";
const DAY = 86_400_000;
const MAX_RECENT = 25;
const MAX_ROWS = 6;
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, weekday: "short", month: "short", day: "numeric" });
const clock = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const timeOf = (at: number) => clock.format(at).toLowerCase().replace(/\s/g, " ");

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
  records: Visit[];
  paths: string[];
  previous: Entry | null;
  byPath: Map<string, Entry | null>;
  views: Map<string, { entry: Entry | null; position: number }>;
};
type Network = ReturnType<NetworkDirectory["lookup"]>;
type Connection = { publicIp: boolean; key?: string; network: Network; location: ReturnType<CityDirectory["lookup"]>; count: number };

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
  if (visit.previousPath && visit.previousPath !== tab.paths.at(-1)) return tab.byPath.get(visit.previousPath) ?? null;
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

function indexTab(tab: Tab) {
  // A copied tab can inherit the same counter. Fall back to document links
  // and receipt order when the sequence is incomplete or duplicated.
  const numbers = new Set(tab.records.map((v) => tabSequence(v.sequence)));
  if (!numbers.has(null) && numbers.size === tab.records.length) {
    tab.records.sort((a, b) => a.sequence! - b.sequence!);
    for (const visit of tab.records) rememberView(visit, tab);
    return;
  }
  const documents = new Map(tab.records.filter((v) => !v.documentViewId).map((v) => [v.id, v]));
  for (const visit of tab.records) {
    const first = visit.documentViewId && documents.get(visit.documentViewId);
    if (first) rememberView(first, tab);
    rememberView(visit, tab);
  }
}

function classify(records: Visit[], directory: NetworkDirectory | null, secret: string,
  places: CityDirectory | "capture" | null, since: number, { session, address }: Filters,
  filterTraffic?: (kind: TrafficKind) => boolean) {
  const tabs = new Map<string, Tab>();
  const connections = new Map<string, Connection>();
  const excludedViews = new Map<string, number>();
  const addressMatches = address ? new Map<string, boolean>() : null;
  const automation = new Map<string, boolean>();
  function isAutomated(agent: string) {
    if (!automation.has(agent)) automation.set(agent, reportedAutomation(agent));
    return automation.get(agent)!;
  }
  // Collect the full history of each matching tab, including arrivals before the cutoff.
  const ordered = [];
  for (let i = records.length - 1; i >= 0; i--) {
    const visit = records[i];
    const trafficKind = dashboardTraffic(visit, isAutomated);
    const sessionId = trafficGroup(trafficKind) === "browser" ? visitUuid(visit.sessionId) : null;
    const inSession = !session || sessionId === session;
    let tab: Tab | undefined;
    if (inSession && sessionId) {
      tab = tabs.get(sessionId) ?? { records: [], paths: [], previous: null, byPath: new Map(), views: new Map() };
      tabs.set(sessionId, tab);
      tab.records.push(visit);
    }
    const ip = lookupAddress(visit.ip);
    const inScope = inSession && visit.at >= since;
    // Check each canonical IP once, after collecting tab history and before counting traffic.
    if (inScope && addressMatches) {
      if (!ip) continue;
      if (!addressMatches.has(ip)) addressMatches.set(ip, addressKey(ip, secret) === address);
      if (!addressMatches.get(ip)) continue;
    }
    // Address totals span all retained traffic, even when a row needs no enrichment.
    if (inScope && (!filterTraffic || filterTraffic(trafficKind))) {
      ordered.push({ visit, sessionId, trafficKind, tab, ip });
    } else if (ip) excludedViews.set(ip, (excludedViews.get(ip) ?? 0) + 1);
  }
  return ordered.map(({ visit, sessionId, trafficKind, tab, ip }) => {
    if (tab && !tab.views.size) indexTab(tab);
    const { entry, position } = tab?.views.get(visit.id) ?? { entry: getEntry(visit, tab), position: null };
    let connection = ip ? connections.get(ip) : undefined;
    if (ip) {
      if (!connection) {
        const publicIp = isPublicAddress(ip);
        connection = {
          key: address, publicIp, count: excludedViews.get(ip) ?? 0,
          network: publicIp ? directory?.lookup(ip) ?? null : null,
          location: publicIp && places !== "capture" ? places?.lookup(ip) ?? null : null,
        };
        connections.set(ip, connection);
      }
      connection.count++;
    }
    const route = connection?.network;
    const flags = visit.proxyFlags ?? [];
    const proxy = flags.includes("tor") ? "Tor exit" : flags.includes("vpn") ? "VPN" : flags.length ? "Proxy" : null;
    const network = route?.operator ?? (route?.asn ? `AS${route.asn}` : null);
    const place = places === "capture" ? visit : connection?.location;
    return {
      ...visit, ip, sessionId,
      tab, position,
      connection, entry, network,
      type: proxy ?? route?.type ?? null,
      business: !proxy && route?.type === "Business" && route.asn && !route.alternateAsn ? route.operator : null,
      asn: route?.asn ?? null,
      source: entry?.source ?? "entry unavailable",
      sourceKey: entry?.sourceKey ?? "unknown",
      landing: entry?.landing ?? null,
      ref: entry?.ref ?? null,
      campaign: entry?.campaign ?? null,
      organization: entry?.organization ?? null,
      place: place ? locationLabel(place) : "unknown",
      placeCountry: place?.country ?? null,
      page: visit.path,
      trafficKind,
      trafficLabel: !visit.traffic && (trafficKind === "bot" || trafficKind === "preview")
        ? `${TRAFFIC_LABELS[trafficKind]} (earlier user agent)` : TRAFFIC_LABELS[trafficKind],
    };
  }).reverse();
}
type ClassifiedVisit = ReturnType<typeof classify>[number];

// Collapse identical estimates across the entire filtered period before
// pagination. The map gets counts, never a list of IPs or individual events.
export type PlacePoint = [place: string, latitude: number, longitude: number, count: number];

function placePoints(visits: ClassifiedVisit[], local: boolean) {
  const points = new Map<string, PlacePoint>();
  for (const visit of visits) {
    if (!visit.connection?.publicIp) continue;
    const point = local ? visit.connection.location?.coordinates : captureEstimate(visit)?.coordinates;
    if (!point) continue;
    const { latitude, longitude } = point;
    const key = `${latitude}:${longitude}:${visit.place}`;
    const existing = points.get(key);
    if (existing) existing[3]++;
    else points.set(key, [visit.place, latitude, longitude, 1]);
  }
  return [...points.values()].sort((a, b) => b[3] - a[3] || a[0].localeCompare(b[0]));
}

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
    localEstimate: connection?.location ?? null,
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
    visit.landing, visit.place, visit.placeCountry, visit.referrer, visit.trafficLabel];
  return fields.some((value) => value && value.toLowerCase().includes(query));
}

function breakdown(visits: ClassifiedVisit[], key: BreakdownKey, selected?: string): Row[] {
  const counts = new Map<string, { count: number; icon: string | null; entries: Set<Entry> }>();
  for (const visit of visits) {
    const label = visit[key];
    if (!label) continue;
    let row = counts.get(label);
    if (!row) {
      row = { count: 0, icon: key === "source" ? visit.sourceKey : key === "place" ? visit.placeCountry : null, entries: new Set() };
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

export function buildDashboard(records: Visit[], filters: Filters, now: number, after: string | null,
  directory: NetworkDirectory | null, secret: string, cities: CityDirectory | null = null) {
  const local = filters.geo === "dbip";
  const since = now - (filters.period === "24h" ? 1 : filters.period === "7d" ? 7 : 30) * DAY;
  const selected = breakdownKeys.filter((key) => filters[key]);
  const trafficCounts = new Map<TrafficKind, number>();
  function countAndMatchTraffic(kind: TrafficKind, included = true) {
    if (included) trafficCounts.set(kind, (trafficCounts.get(kind) ?? 0) + 1);
    return matchesTraffic(kind, filters.traffic);
  }
  // Only these filters need enriched rows from other traffic groups to count the traffic links.
  const needsDetails = Boolean(filters.q || selected.length);
  const visits = classify(records, directory, secret, local ? cities : "capture", since, filters,
    needsDetails ? undefined : countAndMatchTraffic);
  const todayKey = dayKey.format(now);
  const yesterday = new Date(todayKey + "T12:00:00Z");
  const yesterdayKey = dayKey.format(yesterday.getTime() - DAY);
  const search = filters.q?.toLowerCase();

  // Count siblings against the other selected dimensions. Send only the leading rows to the browser.
  // Earlier place links omitted the region. Honor those only when the label
  // isn't itself a current place, or a city with a missing region absorbs its neighbors.
  const legacyPlace = !local && filters.place && !records.some((visit) => locationLabel(visit) === filters.place);
  function matches(v: ClassifiedVisit, skip?: BreakdownKey) {
    return selected.every((key) => key === skip || v[key] === filters[key]
      || (legacyPlace && key === "place" && locationLabel({ city: v.city, region: null, country: v.country }) === filters.place));
  }
  const byTraffic: ClassifiedVisit[] = [];
  const filtered: ClassifiedVisit[] = needsDetails ? [] : visits;
  if (needsDetails) {
    for (const visit of visits) {
      if (search && !matchesSearch(visit, search)) continue;
      const included = matches(visit);
      if (!countAndMatchTraffic(visit.trafficKind, included)) continue;
      byTraffic.push(visit);
      if (included) filtered.push(visit);
    }
  }
  const reports = {} as Record<BreakdownKey, Row[]>;
  for (const key of breakdownKeys) {
    const rows = filters[key] ? byTraffic.filter((v) => matches(v, key)) : filtered;
    reports[key] = breakdown(rows, key, filters[key]);
  }
  const arrivals = new Set<Entry>();
  const sessions = new Set<string>();
  const networks = new Set<string>();
  const totals = { today: 0, browserViews: 0, interactions: 0, sessionViews: 0, knownSources: 0, publicIps: 0, withNetwork: 0 };
  // Toronto midnight is always on an hour boundary, even across a DST change.
  const localDays = new Map<number, string>();
  function localDay(at: number) {
    const hour = Math.floor(at / 3_600_000);
    let date = localDays.get(hour);
    if (!date) {
      date = dayKey.format(at);
      localDays.set(hour, date);
    }
    return date;
  }
  for (const visit of filtered) {
    if (localDay(visit.at) === todayKey) totals.today++;
    if (visit.network) {
      totals.withNetwork++;
      networks.add(visit.network);
    }
    if (visit.connection?.publicIp) totals.publicIps++;
    if (visit.sourceKey !== "unknown") totals.knownSources++;
    if (trafficGroup(visit.trafficKind) !== "browser") continue;
    totals.browserViews++;
    if (visit.entry) arrivals.add(visit.entry);
    if (visit.trafficKind === "interaction") totals.interactions++;
    if (visit.sessionId) {
      sessions.add(visit.sessionId);
      totals.sessionViews++;
    }
  }
  const start = after ? filtered.findIndex((v) => v.id === after) + 1 : 0;
  const visible = filtered.slice(start, start + MAX_RECENT);
  const days: Day[] = [];
  for (const visit of visible) {
    // Only visible rows need a link. Visits from the same canonical IP share a connection.
    if (visit.connection && visit.ip) visit.connection.key ||= addressKey(visit.ip, secret);
    const key = localDay(visit.at);
    const label = key === todayKey ? "today" : key === yesterdayKey ? "yesterday" : dayLabel.format(visit.at).toLowerCase();
    if (days.at(-1)?.label !== label) days.push({ label, visits: [] });
    days.at(-1)!.visits.push(recentView(visit));
  }

  const options = Object.entries<string>(TRAFFIC_FILTER_LABELS);
  const current = filters.traffic ?? "browser";
  if (!Object.hasOwn(TRAFFIC_FILTER_LABELS, current) && Object.hasOwn(TRAFFIC_LABELS, current)) {
    options.push([current, TRAFFIC_LABELS[current as TrafficKind]]);
  }
  const active = (Object.keys(filters) as FilterKey[]).filter((key) => key !== "traffic" && key !== "period" && key !== "section").map((key) => ({
    key,
    label: key === "session" ? "tab session" : key === "address" ? "same IP" : key === "geo" ? "DB-IP cities" : filters[key]!,
    clear: filterHref(filters, key === "geo" ? { geo: null, place: null } : { [key]: null }),
  }));
  return {
    filters,
    total: filtered.length,
    ...totals,
    arrivals: arrivals.size,
    sessions: sessions.size,
    networks: networks.size,
    placePoints: reportSection(filters) === "places" ? placePoints(filtered, local) : null,
    cityEdition: local ? cities?.edition ?? null : null,
    reports,
    networkEdition: directory?.edition ?? null,
    typeEdition: directory?.typeEdition ?? null,
    relayEdition: directory?.relayEdition ?? null,
    days,
    older: start + visible.length < filtered.length ? filterHref(filters, { after: visible.at(-1)?.id }) : null,
    newest: after ? filterHref(filters) : null,
    active,
    trafficLinks: options.map(([value, label]) => ({
      label,
      count: [...trafficCounts].reduce((sum, [kind, count]) => matchesTraffic(kind, value) ? sum + count : sum, 0),
      href: filterHref(filters, { traffic: value === "browser" ? null : value }),
      active: value === current,
    })),
    clearFiltersHref: filterHref({ traffic: filters.traffic, period: filters.period, section: filters.section }),
    updated: timeOf(now),
  };
}
export type Dashboard = ReturnType<typeof buildDashboard>;
