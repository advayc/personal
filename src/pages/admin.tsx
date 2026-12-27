import type { GetServerSideProps, InferGetServerSidePropsType } from "next";
import dynamic from "next/dynamic";
import Head from "next/head";
import Link from "next/link";
import Router, { useRouter } from "next/router";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FiArrowRight, FiBriefcase, FiChevronDown, FiCpu, FiEye, FiEyeOff, FiGlobe, FiHelpCircle, FiLink, FiMonitor, FiSearch, FiUser, FiX } from "react-icons/fi";
import { PageIcon, PlaceIcon, SourceIcon } from "@/components/VisitIcons";
import VisitDetails, { CopyButton } from "@/components/visits/VisitDetails";
import { indexablePages } from "@/lib/portfolioPages";
import { SITE_ORIGIN } from "@/lib/site";
import { adminSecret, hasAdminSession, privateResponse } from "@/lib/visits/adminAuth";
import { buildDashboard, type Dashboard, type RecentVisit } from "@/lib/visits/dashboard";
import { BREAKDOWNS, filterHref, readFilters, reportSection, type BreakdownKey, type Filters } from "@/lib/visits/filters";
import { loadCityDirectory } from "@/lib/visits/localCity";
import { loadNetworkDirectory } from "@/lib/visits/networkDirectory";
import { ADMIN_ACTIONS, ADMIN_PATH, campaignTag } from "@/lib/visits/shared";
import { hasVisitStore, readVisits } from "@/lib/visits/store";
import { trafficGroup } from "@/lib/visits/traffic";
import styles from "@/styles/visits.module.css";

const VisitPlacesMap = dynamic(() => import("@/components/maps/VisitLocationMap").then((module) => module.VisitPlacesMap), {
  loading: () => <p className={styles.quiet}>Loading map…</p>,
});

const REFRESH_MS = 30_000;
type Props =
  | { login: true; error: boolean }
  | { login: false; dashboard: Dashboard | null; destinations: string[] };

const trafficBadges = {
  interaction: { label: "Reported input", icon: FiUser },
  browser: { label: "Browser view", icon: FiMonitor },
  automation: { label: "Automated", icon: FiCpu },
  unknown: { label: "Unknown", icon: FiHelpCircle },
};

function TrafficBadge({ visit }: { visit: RecentVisit }) {
  const status = visit.trafficKind === "interaction" ? "interaction" : trafficGroup(visit.trafficKind);
  const { label, icon: Icon } = trafficBadges[status];
  return <span className={styles.trafficBadge} data-status={status} title={visit.trafficLabel}><Icon aria-hidden />{label}</span>;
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

function SignIn({ error }: { error: boolean }) {
  const [visible, setVisible] = useState(false);

  return (
    <section className={styles.intro}>
      <h1>visits.</h1>
      <p>sign in to see recorded page views.</p>
      <form
        className={styles.signIn}
        action={ADMIN_ACTIONS}
        method="post"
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

function Breakdown({ kind, dashboard }: { kind: BreakdownKey; dashboard: Dashboard }) {
  const rows = dashboard.reports[kind];
  const browserOnly = !dashboard.filters.traffic || ["browser", "interaction"].includes(dashboard.filters.traffic);
  const showArrivals = browserOnly && ["source", "ref", "campaign", "landing", "organization"].includes(kind);
  return (
    <section className={styles.breakdown} aria-labelledby={`${kind}-title`}>
      <div className={styles.breakdownTitle}>
        <h2 id={`${kind}-title`}>{BREAKDOWNS[kind]}</h2>
        <span className={styles.count}>{showArrivals ? "arrivals / views" : browserOnly ? "views" : "records"}</span>
      </div>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.label}>
              <Link
                href={filterHref(dashboard.filters, { [kind]: row.active ? null : row.label })}
                scroll={false}
                prefetch={false}
                aria-current={row.active ? "true" : undefined}
                style={{ "--share": row.share } as CSSProperties}
                title={row.label}
              >
                <span className={styles.rowLabel}>
                  <span className={styles.icon}>
                    {kind === "source" ? <SourceIcon source={row.icon ?? ""} /> :
                      kind === "place" ? <PlaceIcon country={row.icon} /> :
                      kind === "network" || kind === "type" ? <FiGlobe /> :
                      kind === "organization" || kind === "business" ? <FiBriefcase /> :
                      kind === "ref" || kind === "campaign" ? <FiLink /> : <PageIcon path={row.label} />}
                  </span>
                  <span>{row.label}</span>
                </span>
                <span className={styles.count}>{showArrivals && <>{row.arrivals} / </>}{row.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className={styles.quiet}>no matching {BREAKDOWNS[kind]}</p>}
    </section>
  );
}

function LinkBuilder({ destinations }: { destinations: string[] }) {
  const [path, setPath] = useState("/");
  const [ref, setRef] = useState("");
  const [campaign, setCampaign] = useState("");
  const tag = campaignTag(ref);
  const name = campaignTag(campaign);
  const valid = tag && (!campaign || name);
  const query = new URLSearchParams({ ref: tag ?? "" });
  if (name) query.set("utm_campaign", name);
  const link = `${SITE_ORIGIN}${path}?${query}`;
  return (
    <details className={styles.builder}>
      <summary><FiLink aria-hidden />create a tagged link</summary>
      <p className={styles.quiet}>Use a different tag for each company or channel. Forwarded copies keep the tag. Leave personal details out.</p>
      <div className={styles.linkFields}>
        <label>destination<select value={path} onChange={(e) => setPath(e.target.value)}>
          {destinations.map((page) => <option key={page} value={page}>{page}</option>)}
        </select></label>
        <label>link tag<input type="text" maxLength={40} placeholder="shopify" autoComplete="off" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
        <label>campaign (optional)<input type="text" maxLength={40} placeholder="summer-internships" autoComplete="off" value={campaign} onChange={(e) => setCampaign(e.target.value)} /></label>
      </div>
      {valid ? <div className={styles.linkResult}><code>{link}</code><CopyButton key={link} label="copy link" value={link} /></div> :
        <p className={styles.quiet}>Start with a letter or number. Use up to 40 letters, numbers, dots, hyphens or underscores.</p>}
    </details>
  );
}

const PANELS = {
  origins: { label: "origins", rows: ["source", "network", "type"] },
  companies: { label: "companies & links", rows: ["organization", "business", "ref", "campaign"] },
  places: { label: "pages & places", rows: ["landing", "page", "place"] },
} as const;
type Panel = keyof typeof PANELS;

function Reports({ dashboard, destinations, selectPanel }: {
  dashboard: Dashboard; destinations: string[]; selectPanel: (section: Panel) => void;
}) {
  const { filters, networkEdition, typeEdition, relayEdition, publicIps, withNetwork, knownSources, total } = dashboard;
  const shown = reportSection(filters);
  return (
    <section aria-label="Traffic breakdowns" className={styles.reports}>
      <div className={styles.switcher} role="group" aria-label="Breakdown type">
        {(Object.keys(PANELS) as Panel[]).map((value) => (
          <button type="button" key={value} aria-pressed={shown === value} onClick={() => {
            if (shown !== value) selectPanel(value);
          }}>{PANELS[value].label}</button>
        ))}
      </div>
      <div className={styles.breakdowns}>
        {PANELS[shown].rows.map((kind) => <Breakdown key={kind} kind={kind} dashboard={dashboard} />)}
      </div>
      {shown === "origins" && (
        <p className={styles.note}>
          {knownSources} of {total} with an entry source · {withNetwork} of {publicIps} public IP records matched an operator.
          {" "}{networkEdition ? <>Operators by <a href="https://db-ip.com" rel="noreferrer">DB-IP</a> · {networkEdition}. </> : "DB-IP directory unavailable. "}
          {typeEdition ? <>Types estimated by <a href="https://github.com/openasn/openasn" rel="noreferrer">OpenASN</a> · {typeEdition}. </> : "Network type directory unavailable. "}
          {relayEdition ? <><a href="https://developer.apple.com/icloud/prepare-your-network-for-icloud-private-relay/" rel="noreferrer">Apple relay ranges</a> · {relayEdition}. </> : "Apple relay list unavailable. "}
          Network ownership alone doesn’t establish who visited.
        </p>
      )}
      {shown === "companies" && (
        <>
          <p className={styles.note}>Company referrals come from public job boards and LinkedIn company pages. Business networks show operators classified by OpenASN after excluding detected proxies and relays. Neither establishes who visited or where they work. Tags show which link was used.</p>
          <LinkBuilder destinations={destinations} />
        </>
      )}
      {shown === "places" && <>
        <nav className={styles.placeSource} aria-label="Location source">
          <span>Location source</span>
          <div className={styles.range}>
            <Link prefetch={false} scroll={false} href={filterHref(filters, { section: "places", place: filters.geo ? null : filters.place, geo: null })}
              aria-current={!filters.geo ? "true" : undefined}>Vercel at capture</Link>
            <Link prefetch={false} scroll={false} href={filterHref(filters, { section: "places", place: filters.geo ? filters.place : null, geo: "dbip" })}
              aria-current={filters.geo ? "true" : undefined}>DB-IP City Lite</Link>
          </div>
        </nav>
        {!dashboard.placePoints ? <p className={styles.quiet} role="status">Loading map…</p>
          : filters.geo && !dashboard.cityEdition ? <p className={styles.quiet} role="status">Local city directory unavailable. Choose Vercel to see saved locations.</p>
          : <VisitPlacesMap key={filterHref(filters)} places={dashboard.placePoints} total={total} filters={filters} />}
        <p className={styles.note}>
          {filters.geo ? <>Cities from the local <a href="https://db-ip.com" rel="noreferrer">DB-IP</a> directory{dashboard.cityEdition && ` dated ${dashboard.cityEdition}`}. IP assignments can change over time.</>
            : "Use DB-IP to check older records that lack city coordinates."}
          {" "}The map covers all matching pages. Locations estimate a network exit and can be far from the visitor.
        </p>
      </>}
    </section>
  );
}

function Search({ filters }: { filters: Filters }) {
  return (
    <form className={styles.search} method="post" action={ADMIN_ACTIONS} role="search">
      <input type="hidden" name="action" value="search" />
      {Object.entries(filters).map(([name, value]) => name !== "q" && name !== "address"
        ? <input key={name} type="hidden" name={name} value={value} /> : null)}
      <FiSearch aria-hidden />
      <input type="search" name="q" key={filters.q ?? ""} defaultValue={filters.q} maxLength={100} autoComplete="off"
        placeholder="Search IP, company, ASN, source, tag, place or page" aria-label="Search all retained visits" />
      <button type="submit" aria-label="Search visits"><FiArrowRight aria-hidden /></button>
    </form>
  );
}

function VisitRow({ visit }: { visit: RecentVisit }) {
  const [open, setOpen] = useState(false);
  // A fresh server snapshot can contain the same visit, even while the row is open.
  const [snapshot, setSnapshot] = useState({ visit, revision: 0 });
  if (snapshot.visit !== visit) setSnapshot({ visit, revision: snapshot.revision + 1 });
  const context = [visit.organization, visit.ref && visit.ref !== visit.organization && `ref=${visit.ref}`].filter(Boolean).join(" · ");
  return (
    <li>
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <span className={styles.when}>
            <time dateTime={visit.iso}>{visit.time}</time>
            <TrafficBadge visit={visit} />
          </span>
          <span className={styles.visitCell}>
            <span className={styles.metaItem}><span className={styles.icon}><PageIcon path={visit.path} /></span>{visit.path}</span>
            <span className={styles.metaItem}><span className={styles.icon}><SourceIcon source={visit.sourceKey} /></span>{visit.source}</span>
            {context && <small>{context}</small>}
          </span>
          <span className={styles.visitCell}>
            <span className={styles.metaItem}><span className={styles.icon}><FiGlobe /></span>{visit.network ?? (visit.ip ? (visit.publicIp ? "unmatched network" : "private or reserved") : "IP unavailable")}</span>
            {visit.ip && <code>{visit.ip}</code>}
          </span>
          <span className={styles.visitCell}>
            <span className={styles.metaItem}><span className={styles.icon}><PlaceIcon country={visit.placeCountry} /></span>{visit.place}</span>
            {visit.type && <span>{visit.type}</span>}
          </span>
          <FiChevronDown className={styles.chevron} aria-hidden="true" />
        </summary>
        <VisitDetails key={`${snapshot.revision}-${visit.id}-${visit.at}-${visit.ip}-${visit.address}`} visit={visit} open={open} />
      </details>
    </li>
  );
}

function useReportSection({ reports, filters, newest, placePoints }: Dashboard) {
  const router = useRouter();
  const [pending, selectPanel] = useState<Panel | null>(null);
  const [loading, setLoading] = useState(false);
  const freshUntil = useRef(0);

  useEffect(() => {
    // A shallow replace changes useRouter() but doesn't deliver new reports.
    freshUntil.current = Date.now() + REFRESH_MS;
    let navigating = false;
    const start = (_url: string, { shallow }: { shallow: boolean }) => {
      if (!shallow) { navigating = true; setLoading(true); }
    };
    const finish = () => { navigating = false; setLoading(false); };
    const refresh = () => {
      if (!navigating && !newest && !document.querySelector("details[open], dialog[open], input:focus, select:focus, figure:focus-within, figure[data-streets]") && document.visibilityState === "visible") {
        void Router.replace(Router.asPath, undefined, { scroll: false });
      }
    };
    // Two history entries marked shallow can have completely different filters.
    Router.beforePopState(({ url, as, options }) => {
      selectPanel(null);
      if (!options.shallow || !as.startsWith(`${ADMIN_PATH}?`)) return true;
      void Router.replace(url, as, { ...options, shallow: false });
      return false;
    });
    Router.events.on("routeChangeStart", start);
    Router.events.on("routeChangeComplete", finish);
    Router.events.on("routeChangeError", finish);
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      Router.beforePopState(() => true);
      Router.events.off("routeChangeStart", start);
      Router.events.off("routeChangeComplete", finish);
      Router.events.off("routeChangeError", finish);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reports, newest]);

  // Let a pending filter or refresh finish before applying the last selection.
  useEffect(() => {
    if (!pending || loading) return;
    if (router.query.section === pending) {
      selectPanel(null);
      return;
    }
    const after = typeof router.query.after === "string" ? router.query.after : null;
    const shallow = Date.now() < freshUntil.current && (pending !== "places" || placePoints !== null);
    void router.replace(filterHref(filters, { section: pending, after }), undefined, { scroll: false, shallow })
      .finally(() => selectPanel((value) => value === pending ? null : value));
  }, [pending, loading, router, filters, placePoints]);

  return { section: pending ?? readFilters(router.query).section, selectPanel };
}

function Activity({ dashboard, destinations }: { dashboard: Dashboard; destinations: string[] }) {
  const { total, today, browserViews, sessions, sessionViews, interactions, networks, days, older, newest, active, trafficLinks, clearFiltersHref, updated } = dashboard;
  const { section, selectPanel } = useReportSection(dashboard);
  const filters = section ? { ...dashboard.filters, section } : dashboard.filters;
  function sectionHref(href: string) {
    if (!section || section === dashboard.filters.section) return href;
    const url = new URL(href, SITE_ORIGIN);
    url.searchParams.set("section", section);
    return url.pathname + url.search;
  }
  return (
    <>
      <section className={styles.titleBar}>
        <div>
          <h1>visits.</h1>
          <p className={styles.live}><span aria-hidden />updated {updated} · toronto time</p>
        </div>
        <nav aria-label="Time range" className={styles.range}>
          {(["24h", "7d", "30d"] as const).map((period) => (
            <Link key={period} href={filterHref(filters, { period: period === "30d" ? null : period })} scroll={false} prefetch={false}
              aria-current={(filters.period ?? "30d") === period ? "true" : undefined}>{period}</Link>
          ))}
        </nav>
      </section>
      <dl className={styles.stats}>
        <div><dt>showing</dt><dd>{total}</dd></div>
        <div><dt>today</dt><dd>{today}</dd></div>
        <div><dt>browser arrivals</dt><dd>{dashboard.arrivals}</dd></div>
        <div><dt>reported input</dt><dd>{interactions}</dd></div>
        <div><dt>tab sessions</dt><dd>{sessionViews ? sessions : "—"}</dd></div>
        <div><dt>networks</dt><dd>{networks}</dd></div>
      </dl>
      <nav className={styles.filters} aria-label="Traffic type">
        {trafficLinks.map((link) => (
          <Link key={link.label} href={sectionHref(link.href)} scroll={false} prefetch={false} className={styles.chip} aria-current={link.active ? "true" : undefined}>
            {link.label} <span>{link.count}</span>
          </Link>
        ))}
      </nav>
      <div className={styles.tools}>
        <Search filters={filters} />
        {active.length > 0 && (
          <nav className={styles.active} aria-label="Active filters">
            {active.map((filter) => (
              <Link key={filter.key} href={sectionHref(filter.clear)} scroll={false} prefetch={false} className={styles.chip}>
                {filter.label} <FiX aria-label={`Remove ${filter.key} filter`} />
              </Link>
            ))}
            <Link href={sectionHref(clearFiltersHref)} scroll={false} prefetch={false} className={styles.clearAll}>clear</Link>
          </nav>
        )}
      </div>
      <Reports dashboard={{ ...dashboard, filters }} destinations={destinations} selectPanel={selectPanel} />
      <section className={styles.recent} aria-labelledby="recent-title">
        <div className={styles.recentTitle}>
          <h2 id="recent-title">{newest ? "earlier activity" : "recent activity"}</h2>
          <span>{sessionViews} of {browserViews} browser views had a tab ID</span>
        </div>
        {days.length ? days.map((day) => (
          <div key={day.label}>
            <h3 className={styles.label}>{day.label}</h3>
            <ol>{day.visits.map((visit) => <VisitRow key={visit.id} visit={visit} />)}</ol>
          </div>
        )) : (
          <p className={styles.quiet}>
            {active.length || filters.traffic || filters.period ? "no records match these filters." : "new browser views will show up here."}
          </p>
        )}
        <nav className={styles.pager} aria-label="Visit history">
          {newest && <Link prefetch={false} href={sectionHref(newest)}>newest views</Link>}
          {older && <Link prefetch={false} href={sectionHref(older)}>older views</Link>}
        </nav>
        <p className={styles.note}>Arrivals count distinct entries linked to these browser views. A tab can have several arrivals and one IP can serve many tabs. Reported input means a pointer, wheel or keyboard event on a visible page. Counts cover retained, rate-limited records. The latest view refreshes every 30 seconds and pauses while you inspect a visit.</p>
      </section>
    </>
  );
}

export default function Admin(props: InferGetServerSidePropsType<typeof getServerSideProps>) {
  useEffect(() => {
    try {
      localStorage.removeItem("visits-admin-password");
    } catch {
      // Sign-in still works when local storage is disabled.
    }
  }, []);

  return (
    <div className={props.login ? "portfolio" : "portfolio portfolio-wide"}>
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
            <Activity dashboard={props.dashboard} destinations={props.destinations} />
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

  const filters = readFilters(query);
  let dashboard: Dashboard | null = null;
  if (hasVisitStore()) {
    try {
      const [visits, directory, cities] = await Promise.all([
        readVisits(), loadNetworkDirectory(), filters.geo === "dbip" ? loadCityDirectory() : null,
      ]);
      dashboard = buildDashboard(visits, filters, Date.now(), typeof query.after === "string" ? query.after : null, directory, secret, cities);
    } catch {
      console.error("Could not load portfolio visit activity");
    }
  }
  return { props: { login: false, dashboard, destinations: indexablePages.filter((page) => page !== "/privacy") } };
}) satisfies GetServerSideProps<Props>;
