import type { GetServerSideProps, InferGetServerSidePropsType } from "next";
import Head from "next/head";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState, type CSSProperties } from "react";
import { FiArrowRight, FiChevronDown, FiCpu, FiEye, FiEyeOff, FiHelpCircle, FiMonitor, FiUser, FiX } from "react-icons/fi";
import { adminSecret, hasAdminSession, privateResponse } from "@/lib/visits/adminAuth";
import { ADMIN_ACTIONS, ADMIN_PATH, LOOKUP_PATH, type Visit } from "@/lib/visits/shared";
import type { IpLookupResult } from "@/lib/visits/ipLookup";
import { reportedApp, SOURCE_EVIDENCE_LABELS, sourceOf } from "@/lib/visits/source";
import { TRAFFIC_GROUP_LABELS, TRAFFIC_LABELS, dashboardTraffic, trafficGroup, type TrafficKind } from "@/lib/visits/traffic";
import { reportedAutomation } from "@/lib/visits/requestTraffic";
import { PageIcon, PlaceIcon, SourceIcon } from "@/components/VisitIcons";
import { hasVisitStore, readVisits } from "@/lib/visits/store";
import styles from "@/styles/visits.module.css";

const ZONE = "America/Toronto";
const MAX_RECENT = 25;
const MAX_ROWS = 8;
const REFRESH_MS = 30_000;
const VisitLocationMap = dynamic(() => import("@/components/maps/VisitLocationMap"), {
  loading: () => <p className={styles.quiet}>Loading map…</p>,
});
type TrafficGroup = keyof typeof TRAFFIC_GROUP_LABELS;
const BREAKDOWNS = ["source", "place", "page"] as const;
const FILTERS = [...BREAKDOWNS, "traffic"] as const;
type BreakdownKey = (typeof BREAKDOWNS)[number];
type FilterKey = (typeof FILTERS)[number];
type Filters = Partial<Record<FilterKey, string>>;

type Row = { label: string; icon: string | null; count: number; share: number; href: string; active: boolean };
type RecentVisit = Visit & { iso: string; time: string; place: string; source: string; sourceKey: string; trafficKind: TrafficKind; trafficLabel: string };
type Day = { label: string; visits: RecentVisit[] };
type Dashboard = {
  total: number;
  today: number;
  week: number;
  browserViews: number;
  automation: number;
  sourceCount: number;
  sources: Row[];
  places: Row[];
  pages: Row[];
  days: Day[];
  older: string | null;
  newest: string | null;
  active: { key: FilterKey; label: string; clear: string }[];
  trafficLinks: { label: string; count: number; href: string; active: boolean }[];
  clearFiltersHref: string;
  updated: string;
};
type Props =
  | { login: true; error: boolean }
  | { login: false; dashboard: Dashboard | null };

const countries = new Intl.DisplayNames(["en-CA"], { type: "region" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, weekday: "short", month: "short", day: "numeric" });
const clock = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true });

function placeOf(visit: Visit) {
  const country = visit.country && /^[A-Z]{2}$/.test(visit.country) ? countries.of(visit.country) : null;
  return [visit.city, country].filter(Boolean).join(", ") || "unknown";
}

const locationSources = {
  ripestat: "RIPEstat GeoLite2",
  "maxmind-geolite": "MaxMind GeoLite City",
  "maxmind-geoip": "MaxMind GeoIP City Plus",
};

const trafficBadges = {
  interaction: { label: "Human signal", icon: FiUser },
  browser: { label: "Browser view", icon: FiMonitor },
  automation: { label: "Automated", icon: FiCpu },
  unknown: { label: "Unknown", icon: FiHelpCircle },
};

function TrafficBadge({ visit }: { visit: RecentVisit }) {
  const status = visit.trafficKind === "interaction" ? "interaction" : trafficGroup(visit.trafficKind);
  const { label, icon: Icon } = trafficBadges[status];
  return <span className={styles.trafficBadge} data-status={status} title={visit.trafficLabel}><Icon aria-hidden />{label}</span>;
}

function classify(visit: Visit) {
  const source = sourceOf(visit);
  const trafficKind = dashboardTraffic(visit, reportedAutomation);
  return {
    ...visit,
    source: source.label,
    sourceKey: source.key,
    place: placeOf(visit),
    page: visit.path,
    trafficKind,
    trafficLabel: !visit.traffic && trafficKind !== "legacy"
      ? `${TRAFFIC_LABELS[trafficKind]} (earlier user agent)`
      : TRAFFIC_LABELS[trafficKind],
  };
}
type ClassifiedVisit = ReturnType<typeof classify>;

function hrefWith(filters: Filters, key: FilterKey, value: string | null) {
  const params = new URLSearchParams();
  for (const name of FILTERS) {
    const next = name === key ? value : filters[name];
    if (next) params.set(name, next);
  }
  const query = params.toString();
  return query ? `${ADMIN_PATH}?${query}` : ADMIN_PATH;
}

function matches(visit: ClassifiedVisit, filters: Filters, skip?: FilterKey) {
  return FILTERS.every((key) => {
    if (key === skip || !filters[key]) return true;
    if (key === "traffic") return trafficGroup(visit.trafficKind) === filters.traffic;
    return visit[key] === filters[key];
  });
}

// Each breakdown counts visits matching the other filters, so a selected row keeps its siblings visible.
function breakdown(visits: ClassifiedVisit[], filters: Filters, key: BreakdownKey): Row[] {
  const counts = new Map<string, number>();
  const icons = new Map<string, string | null>();
  for (const visit of visits) {
    if (!matches(visit, filters, key)) continue;
    const label = visit[key];
    counts.set(label, (counts.get(label) ?? 0) + 1);
    if (!icons.has(label)) icons.set(label, key === "source" ? visit.sourceKey : key === "place" ? visit.country : visit.path);
  }
  const rows = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = rows[0]?.[1] ?? 1;
  const visible = rows.slice(0, MAX_ROWS);
  const selected = filters[key];
  if (selected && !visible.some(([label]) => label === selected)) {
    const row = rows.find(([label]) => label === selected);
    if (row) visible.push(row);
  }
  return visible.map(([label, count]) => ({
    label,
    icon: icons.get(label) ?? null,
    count,
    share: count / top,
    active: selected === label,
    href: hrefWith(filters, key, selected === label ? null : label),
  }));
}

function buildDashboard(records: Visit[], filters: Filters, now: number, after: string | null): Dashboard {
  const visits = records.map(classify);
  const filtered = visits.filter((visit) => matches(visit, filters));
  const todayKey = dayKey.format(now);
  const yesterdayKey = dayKey.format(now - 86_400_000);
  const trafficCounts = new Map<TrafficGroup, number>();
  let allTraffic = 0;
  const automation = filtered.filter((visit) => trafficGroup(visit.trafficKind) === "automation").length;
  for (const visit of visits) {
    if (!matches(visit, filters, "traffic")) continue;
    allTraffic++;
    const group = trafficGroup(visit.trafficKind);
    trafficCounts.set(group, (trafficCounts.get(group) ?? 0) + 1);
  }

  const cursor = after ? filtered.findIndex((visit) => visit.id === after) : -1;
  const start = after && cursor < 0 ? filtered.length : cursor + 1;
  const visible = filtered.slice(start, start + MAX_RECENT);
  const base = new URLSearchParams(filters);
  const newest = base.size ? ADMIN_PATH + "?" + base : ADMIN_PATH;
  const last = visible.at(-1);
  if (last) base.set("after", last.id);
  const days: Day[] = [];
  for (const visit of visible) {
    const key = dayKey.format(visit.at);
    const label = key === todayKey ? "today" : key === yesterdayKey ? "yesterday" : dayLabel.format(visit.at).toLowerCase();
    if (days.at(-1)?.label !== label) days.push({ label, visits: [] });
    days.at(-1)!.visits.push({
      ...visit,
      iso: new Date(visit.at).toISOString(),
      time: clock.format(visit.at).toLowerCase().replace(/\s/g, " "),
    });
  }

  const groups: TrafficGroup[] = ["browser", "automation"];
  if (trafficCounts.has("unknown") || filters.traffic === "unknown") groups.push("unknown");
  const trafficLinks = [null, ...groups].map((value) => ({
    label: value ? TRAFFIC_GROUP_LABELS[value] : "all",
    count: value ? trafficCounts.get(value) ?? 0 : allTraffic,
    href: hrefWith(filters, "traffic", value),
    active: value === (filters.traffic ?? null),
  }));

  return {
    total: filtered.length,
    today: filtered.filter((visit) => dayKey.format(visit.at) === todayKey).length,
    week: filtered.filter((visit) => visit.at > now - 7 * 86_400_000).length,
    browserViews: filtered.filter((visit) => trafficGroup(visit.trafficKind) === "browser").length,
    automation,
    sourceCount: new Set(filtered.filter((visit) => visit.sourceKey !== "unknown").map((visit) => visit.source)).size,
    sources: breakdown(visits, filters, "source"),
    places: breakdown(visits, filters, "place"),
    pages: breakdown(visits, filters, "page"),
    days,
    older: start + visible.length < filtered.length ? ADMIN_PATH + "?" + base : null,
    newest: after ? newest : null,
    active: BREAKDOWNS.filter((key) => filters[key]).map((key) => ({
      key,
      label: filters[key]!,
      clear: hrefWith(filters, key, null),
    })),
    trafficLinks,
    clearFiltersHref: hrefWith({ traffic: filters.traffic }, "source", null),
    updated: clock.format(now).toLowerCase(),
  };
}

function Header({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="site-header">
      <Link href="/" className="site-name">
        advay chandorkar<span className="accent-dot">.</span>
      </Link>
      {signedIn && (
        <nav aria-label="Admin navigation">
          <Link href={ADMIN_PATH} aria-current="page">visits</Link>
          <form action={ADMIN_ACTIONS} method="post">
            <button className={styles.textButton} name="action" value="logout">sign out</button>
          </form>
        </nav>
      )}
    </header>
  );
}

function Breakdown({ title, kind, rows }: { title: string; kind: BreakdownKey; rows: Row[] }) {
  return (
    <section className={styles.breakdown} aria-labelledby={`${title}-title`}>
      <h2 id={`${title}-title`}>{title}</h2>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.label}>
              <Link
                href={row.href}
                scroll={false}
                aria-current={row.active ? "true" : undefined}
                style={{ "--share": row.share } as CSSProperties}
              >
                <span className={styles.rowLabel}>
                  <span className={styles.icon}>
                    {kind === "source" ? <SourceIcon source={row.icon ?? ""} /> :
                      kind === "place" ? <PlaceIcon country={row.icon} /> :
                      <PageIcon path={row.label} />}
                  </span>
                  <span>{row.label}</span>
                </span>
                <span className={styles.count}>{row.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.quiet}>nothing yet</p>
      )}
    </section>
  );
}

const PASSWORD_KEY = "visits-admin-password";

function SignIn({ error }: { error: boolean }) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(PASSWORD_KEY);
    if (saved) setPassword(saved);
  }, []);

  function remember(value: string) {
    setPassword(value);
    if (value) localStorage.setItem(PASSWORD_KEY, value);
    else localStorage.removeItem(PASSWORD_KEY);
  }

  return (
    <section className={styles.intro}>
      <h1>visits.</h1>
      <p>sign in to see recorded page views.</p>
      <form
        className={styles.signIn}
        action={ADMIN_ACTIONS}
        method="post"
        onSubmit={() => { if (password) localStorage.setItem(PASSWORD_KEY, password); }}
      >
        <input type="hidden" name="action" value="login" />
        <label htmlFor="password" className={styles.label}>password</label>
        <div className={styles.field}>
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            required
            maxLength={128}
            autoFocus
            value={password}
            onChange={(event) => remember(event.target.value)}
            aria-invalid={error || undefined}
            aria-describedby={error ? "password-error" : undefined}
          />
          <button
            type="button"
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            onClick={() => setVisible((open) => !open)}
          >
            {visible ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
          </button>
          <button type="submit" aria-label="Sign in"><FiArrowRight aria-hidden="true" /></button>
        </div>
        {error && <p id="password-error" className={styles.error} role="alert">that password didn’t match.</p>}
      </form>
    </section>
  );
}

function AddressLookup({ ip, visit }: { ip: string; visit: RecentVisit }) {
  const [result, setResult] = useState<IpLookupResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [mapSelection, setMapSelection] = useState<"lookup" | "capture">("lookup");

  async function checkAddress() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(LOOKUP_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip }),
        signal: AbortSignal.timeout(12_000),
      });
      if (response.status === 401) {
        setError("Your session expired. Sign in again to look up this address.");
        return;
      }
      if (!response.ok) throw new Error("Lookup failed");
      setResult(await response.json() as IpLookupResult);
    } catch {
      setError("The lookup could not finish. Try again.");
    } finally {
      setPending(false);
    }
  }

  const { location, routing, registration, reverseDns, torExit } = result ?? {};
  const lookupSource = location ? locationSources[location.source] : "IP location estimate";
  const capture = visit.country && /^[A-Z]{2}$/.test(visit.country) ? {
    country: visit.country,
    city: visit.city,
    region: visit.region,
    coordinates: visit.captureCoordinates ?? null,
    accuracyRadiusKm: null,
  } : null;
  const showCapture = Boolean(capture && (!location || mapSelection === "capture"));
  const mapLocation = showCapture ? capture : location;
  const place = location && [...new Set([location.city, location.region, countries.of(location.country) ?? location.country].filter(Boolean))].join(", ");
  const rows: [keyof Pick<IpLookupResult, "location" | "routing" | "registration" | "reverseDns" | "torExit">, string, string | null][] = [
    ["location", location ? `Location · ${lookupSource}` : "Location estimate", place || null],
    ["routing", "Routing · RIPEstat", routing ? [routing.prefix, ...routing.origins.map(({ asn, holder }) => [`AS${asn}`, holder].filter(Boolean).join(" · "))].join(" / ") : null],
    ["registration", "Registration · RDAP", registration ? [registration.registry, registration.holder, registration.name, registration.range].filter(Boolean).join(" · ") : null],
    ["reverseDns", "Reverse DNS", reverseDns ? `${reverseDns.name} (${reverseDns.confirmed === true ? "forward match" : reverseDns.confirmed === false ? "no forward match" : "forward check unavailable"})` : null],
    ["torExit", "Tor exit · current IPv4 list", torExit === true ? "Listed" : torExit === false ? "No match on current list" : result?.ip.includes(":") ? "IPv6 check unavailable" : null],
  ];
  return (
    <div className={styles.lookup}>
      <button type="button" className={styles.chip} disabled={pending} onClick={() => void checkAddress()}>
        {pending ? "Looking up IP…" : result ? "Refresh IP lookup" : "Look up IP"}
      </button>
      <div aria-live="polite">
        {error && <p className={styles.error}>{error}</p>}
        {result && (result.public ? (
          <>
            <p className={styles.quiet}>Checked <time dateTime={new Date(result.checkedAt).toISOString()}>{new Date(result.checkedAt).toLocaleString("en-CA", { timeZone: ZONE })}</time> Toronto time. The map estimates the network location and may reflect a VPN or proxy.</p>
            {location && capture && (
              <div className={styles.lookupOptions} role="group" aria-label="Map location estimate">
                <button type="button" className={styles.chip} aria-pressed={!showCapture} onClick={() => setMapSelection("lookup")}>Current lookup</button>
                <button type="button" className={styles.chip} aria-pressed={showCapture} onClick={() => setMapSelection("capture")}>At capture</button>
              </div>
            )}
            {mapLocation && <VisitLocationMap key={`${result.checkedAt}:${showCapture}`} location={mapLocation} source={showCapture ? "Vercel at capture" : lookupSource} />}
            <dl className={styles.details}>
              {rows.map(([source, label, value]) => (
                <div key={source}><dt>{label}</dt><dd>{value ?? (result.unavailable.includes(source) ? "Source unavailable" : "No record returned")}</dd></div>
              ))}
              {location?.timeZone && <div><dt>Estimated time zone</dt><dd>{location.timeZone}</dd></div>}
              {location?.network && <div><dt>Matching location network</dt><dd>{location.network}</dd></div>}
              {location?.coveragePercent != null && <div><dt>IP space covered</dt><dd>{location.coveragePercent}% of the queried IP space</dd></div>}
              {location?.dataAsOf && <div><dt>Location data timestamp</dt><dd>{location.dataAsOf}</dd></div>}
              {registration?.country && <div><dt>Address registry country</dt><dd>{countries.of(registration.country) ?? registration.country}</dd></div>}
              {result.unavailable.includes("maxmind") && <div><dt>Direct MaxMind lookup</dt><dd>Source unavailable</dd></div>}
            </dl>
          </>
        ) : <p className={styles.quiet}>This address is private or reserved and has no public lookup.</p>)}
      </div>
    </div>
  );
}

function VisitDetails({ visit }: { visit: RecentVisit }) {
  const missing = "Not recorded";
  const attribution = sourceOf(visit);
  const rows = [
    ["Recorded at (UTC)", visit.iso],
    ["Page", visit.path],
    ["Requested host", visit.requestedHost],
    ["Traffic", visit.trafficLabel],
    ["Source evidence", SOURCE_EVIDENCE_LABELS[attribution.evidence]],
    [visit.referrerVia === "request" ? "HTTP referrer" : "Reported referrer", visit.referrer ? visit.referrer + (visit.referrerPath ?? "") : null],
    ["Previous portfolio page", visit.previousPath],
    ["Link tag · utm_source", visit.utmSource],
    ["Link tag · utm_medium", visit.utmMedium],
    ["Link tag · ref", visit.refTag],
    ...(visit.clickMarker ? [["Click parameter present", visit.clickMarker]] : []),
    ...(visit.tag ? [["Earlier link tag", visit.tag]] : []),
    ["Connection IP", visit.ip],
    ["Address supplied by", visit.ipSource === "socket" ? "Server connection" : visit.ipSource],
    ["Location at capture · Vercel estimate", [visit.city, visit.region, visit.country].filter(Boolean).join(", ")],
    ...(visit.captureTimeZone ? [["Time zone at capture", visit.captureTimeZone]] : []),
    ["In-app browser signal", reportedApp(visit.agent)?.label],
    ["Reported user agent", visit.agent],
  ];
  return (
    <>
      <dl className={styles.details}>
        {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value || missing}</dd></div>)}
      </dl>
      {visit.ip && <AddressLookup key={visit.ip} ip={visit.ip} visit={visit} />}
    </>
  );
}

function Activity({ dashboard }: { dashboard: Dashboard }) {
  const { total, today, week, browserViews, automation, sourceCount, sources, places, pages, days, older, newest, active, trafficLinks, clearFiltersHref, updated } = dashboard;
  const router = useRouter();

  // Re-run getServerSideProps so new visits appear without a manual reload.
  useEffect(() => {
    const refresh = () => {
      if (!newest && !document.querySelector("details[open]") && document.visibilityState === "visible") void router.replace(router.asPath, undefined, { scroll: false });
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, newest]);
  return (
    <>
      <section className={styles.intro}>
        <h1>visits.</h1>
        <p>recorded traffic from the last 30 days, in toronto time. human signal means the browser reported input.</p>
        <p className={styles.live}><span aria-hidden="true" />updated {updated}{!newest && " · refreshes every 30 seconds while browsing the list"}</p>
      </section>

      <dl className={styles.stats}>
        <div><dt>showing</dt><dd>{total}</dd></div>
        <div><dt>browser views</dt><dd>{browserViews}</dd></div>
        <div><dt>automation signals</dt><dd>{automation}</dd></div>
        <div><dt>this week</dt><dd>{week}</dd></div>
        <div><dt>today</dt><dd>{today}</dd></div>
        <div><dt>sources</dt><dd>{sourceCount}</dd></div>
      </dl>

      <div className={styles.filters} aria-label="Traffic type">
        <span>traffic</span>
        {trafficLinks.map((link) => (
          <Link
            key={link.label}
            href={link.href}
            scroll={false}
            className={styles.chip}
            aria-current={link.active ? "true" : undefined}
          >
            {link.label} · {link.count}
          </Link>
        ))}
      </div>

      {active.length > 0 && (
        <div className={styles.filters} aria-label="Active filters">
          <span>showing</span>
          {active.map((filter) => (
            <Link key={filter.key} href={filter.clear} scroll={false} className={styles.chip}>
              {filter.label}
              <FiX aria-label={`Remove ${filter.key} filter`} />
            </Link>
          ))}
          <Link href={clearFiltersHref} scroll={false} className={styles.clearAll}>clear</Link>
        </div>
      )}

      <div className={styles.breakdowns}>
        <Breakdown title="sources" kind="source" rows={sources} />
        <Breakdown title="places" kind="place" rows={places} />
      </div>
      <Breakdown title="pages" kind="page" rows={pages} />

      <section className={styles.recent} aria-labelledby="recent-title">
        <h2 id="recent-title">recent</h2>
        {days.length ? (
          days.map((day) => (
            <div key={day.label}>
              <h3 className={styles.label}>{day.label}</h3>
              <ol>
                {day.visits.map((visit) => (
                  <li key={visit.id}>
                    <details>
                      <summary>
                        <time dateTime={visit.iso}>{visit.time}</time>
                        <span className={styles.visitPath}>
                          <span className={styles.icon}><PageIcon path={visit.path} /></span>
                          {visit.path}
                        </span>
                        <span className={styles.visitMeta}>
                          <TrafficBadge visit={visit} />
                          <span className={styles.metaItem}>
                            <span className={styles.icon}><PlaceIcon country={visit.country} /></span>
                            {visit.place}
                          </span>
                          <span className={styles.metaItem}>
                            <span className={styles.icon}><SourceIcon source={visit.sourceKey} /></span>
                            {visit.source}
                          </span>
                        </span>
                        <FiChevronDown className={styles.chevron} aria-hidden="true" />
                      </summary>
                      <VisitDetails visit={visit} />
                    </details>
                  </li>
                ))}
              </ol>
            </div>
          ))
        ) : (
          <p className={styles.quiet}>
            {newest ? "no older records remain." : active.length ? "no records match these filters." : "new traffic will show up here."}
          </p>
        )}
        <nav className={styles.pager} aria-label="Visit history">
          {newest && <Link href={newest} scroll={false}>newest views</Link>}
          {older && <Link href={older} scroll={false}>older views</Link>}
        </nav>
      </section>
    </>
  );
}

export default function Admin(props: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <div className="portfolio">
      <Head>
        <title>visits</title>
        <meta name="robots" content="noindex,nofollow,noarchive" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <link rel="icon" href="/favicon.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#171717" />
        <meta property="og:type" content="website" />
        <meta property="og:title" content="visits · advay chandorkar" />
        <meta property="og:description" content="private visit dashboard" />
        <meta property="og:image" content="https://advayc.ca/meta.png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="Advay Chandorkar — building things people use" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="visits · advay chandorkar" />
        <meta name="twitter:description" content="private visit dashboard" />
        <meta name="twitter:image" content="https://advayc.ca/meta.png" />
      </Head>
      <div className="site-column">
        <Header signedIn={!props.login} />
        <main id="main">
          {props.login ? (
            <SignIn error={props.error} />
          ) : props.dashboard ? (
            <Activity dashboard={props.dashboard} />
          ) : (
            <section className={styles.intro}>
              <h1>visits.</h1>
              <p role="status">visit storage is unavailable. try refreshing in a moment.</p>
            </section>
          )}
        </main>
        <footer className="site-footer">
          <div className="footer-top">
            <Link href="/">back to the site</Link>
            <span>browsers that send do not track are skipped.</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export const getServerSideProps = (async ({ req, res, query }) => {
  privateResponse(res);
  const secret = adminSecret();
  if (!secret) return { notFound: true };
  if (!hasAdminSession(req.cookies, secret)) return { props: { login: true, error: query.result === "password" } };

  const filters: Filters = {};
  for (const key of FILTERS) {
    const value = query[key];
    if (typeof value === "string" && value.length <= 200) filters[key] = value;
  }
  if (filters.traffic && !Object.hasOwn(TRAFFIC_GROUP_LABELS, filters.traffic)) {
    if (Object.hasOwn(TRAFFIC_LABELS, filters.traffic)) filters.traffic = trafficGroup(filters.traffic as TrafficKind);
    else delete filters.traffic;
  }

  let dashboard: Dashboard | null = null;
  if (hasVisitStore()) {
    try {
      dashboard = buildDashboard(await readVisits(), filters, Date.now(), typeof query.after === "string" ? query.after : null);
    } catch {
      console.error("Could not load portfolio visit activity");
    }
  }
  return { props: { login: false, dashboard } };
}) satisfies GetServerSideProps<Props>;
