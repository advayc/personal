import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { FiArrowRight, FiCheck, FiCopy } from "react-icons/fi";
import type { RecentVisit } from "@/lib/visits/dashboard";
import { filterHref } from "@/lib/visits/filters";
import type { IpLocation, IpLookupResult } from "@/lib/visits/ipLookup";
import { captureEstimate, locationLabel, LOCATION_SOURCES, type Estimate } from "@/lib/visits/locationEvidence";
import { LOOKUP_PATH, NAVIGATION_LABELS } from "@/lib/visits/shared";
import { reportedApp, SOURCE_EVIDENCE_LABELS, sourceOf } from "@/lib/visits/source";
import styles from "@/styles/visits.module.css";

const ZONE = "America/Toronto";
const LOCAL_ESTIMATE_TTL_MS = 30_000;
const countries = new Intl.DisplayNames(["en-CA"], { type: "region" });
const VisitLocationMap = dynamic(() => import("@/components/maps/VisitLocationMap"), {
  loading: () => <p className={styles.quiet}>Loading map…</p>,
});

type LocalChecks = { saved?: { estimate: IpLocation; savedAt: number } };

function AddressLookup({ visit, checks }: { visit: RecentVisit; checks: MutableRefObject<LocalChecks> }) {
  const [result, setResult] = useState<IpLookupResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [local, setLocal] = useState<IpLocation | null | undefined>(() => {
    const { saved } = checks.current;
    if (visit.localEstimate || !saved) return visit.localEstimate ?? undefined;
    const age = Date.now() - saved.savedAt;
    return age >= 0 && age < LOCAL_ESTIMATE_TTL_MS ? saved.estimate : undefined;
  });
  const [localFailed, setLocalFailed] = useState(false);
  const { id, at } = visit;

  useEffect(() => {
    if (local !== undefined) return;
    const current = checks.current;
    current.saved = undefined;
    const controller = new AbortController();
    const signal = AbortSignal.any?.([controller.signal, AbortSignal.timeout(12_000)]) ?? controller.signal;
    void fetch(LOOKUP_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, at, mode: "local" }),
      signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("City lookup unavailable");
      const estimate: IpLocation | null = (await response.json())?.localEstimate ?? null;
      if (signal.aborted) throw new Error("City lookup aborted");
      if (estimate?.source === "dbip" && checks.current === current) current.saved = { estimate, savedAt: Date.now() };
      setLocal(estimate);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setLocal(null);
        setLocalFailed(true);
      }
    });
    return () => controller.abort();
  }, [id, at, local, checks]);

  async function checkAddress() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(LOOKUP_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, at, mode: "live" }),
        signal: AbortSignal.timeout(12_000),
      });
      if (response.status === 401 || response.status === 404) {
        // Invalidate both a saved estimate and any local check still in flight.
        checks.current = {};
        setError(response.status === 401
          ? "Your session expired. Sign in again to look up this address."
          : "This visit is no longer in the log.");
        return;
      }
      if (!response.ok) throw new Error("Lookup failed");
      const next = await response.json() as IpLookupResult;
      setResult(next);
    } catch {
      setError("The lookup could not finish. Try again.");
    } finally {
      setPending(false);
    }
  }

  const { location, routing, registration, reverseDns, torExit } = result ?? {};
  const traits = location?.traits;
  const lookupSource = location ? LOCATION_SOURCES[location.source] : "IP location estimate";
  const localEstimate = result?.localEstimate ?? (location?.source === "dbip" ? location : visit.localEstimate ?? local);
  const estimates: Estimate[] = [];
  const capture = captureEstimate(visit);
  if (capture) estimates.push(capture);
  if (localEstimate) estimates.push(localEstimate);
  if (location && location.source !== "dbip") estimates.push(location);
  const place = location && locationLabel(location);
  const rows: [keyof Pick<IpLookupResult, "location" | "routing" | "registration" | "reverseDns" | "torExit">, string, string | null][] = [
    ["location", location ? `Location · ${lookupSource}` : "Location estimate", place || null],
    ["routing", "Routing · RIPEstat", routing ? [routing.prefix, ...routing.origins.map(({ asn, holder }) => [`AS${asn}`, holder].filter(Boolean).join(" · "))].join(" / ") : null],
    ["registration", "Registered network organization · RDAP", registration?.organization ?? null],
    ["registration", "Address block · RDAP", registration ? [registration.registry, registration.organization ? null : registration.holder, registration.name, registration.range].filter(Boolean).join(" · ") : null],
    ["reverseDns", "Reverse DNS", reverseDns ? `${reverseDns.name} (${reverseDns.confirmed === true ? "forward match" : reverseDns.confirmed === false ? "no forward match" : "forward check unavailable"})` : null],
    ["torExit", "Tor exit · current IPv4 list", torExit === true ? "Listed" : torExit === false ? "No match on current list" : result?.ip.includes(":") ? "IPv6 check unavailable" : null],
  ];
  const routeChanged = routing?.origins.length && visit.asn && !routing.origins.some(({ asn }) => asn === visit.asn);
  return (
    <div className={styles.lookup}>
      {estimates.length > 0 && <VisitLocationMap estimates={estimates} />}
      {localEstimate && <p className={styles.quiet}>
        <a className="underline" href="https://db-ip.com" rel="noreferrer">DB-IP City Lite</a> · {localEstimate.dataAsOf} · local directory
        {localEstimate.network && <> · matched block <code>{localEstimate.network}</code></>}
      </p>}
      {!localEstimate && local === undefined && <p className={styles.quiet} role="status">Checking the local city directory…</p>}
      {!localEstimate && localFailed && <p className={styles.quiet} role="status">The local city check failed. Reopen this visit to retry.</p>}
      {!estimates.length && !localFailed && local === null && <p className={styles.quiet}>No saved or local location was available for this address.</p>}
      <p className={styles.quiet}>Pins estimate the network exit. A VPN, relay or mobile carrier can place it far from the visitor. Zoom changes map detail only.</p>
      <button type="button" className={styles.chip} disabled={pending} onClick={() => void checkAddress()}>
        {pending ? "Looking up IP…" : result ? "Refresh IP lookup" : "Look up IP"}
      </button>
      <p className={styles.quiet}>The live lookup checks external location, routing, registry and DNS services.</p>
      <div aria-live="polite">
        {error && <p className={styles.error}>{error}</p>}
        {result && (result.public ? (
          <>
            <p className={styles.quiet}>Checked <time dateTime={new Date(result.checkedAt).toISOString()}>{new Date(result.checkedAt).toLocaleString("en-CA", { timeZone: ZONE })}</time> Toronto time.</p>
            {Boolean(routeChanged) && <p className={styles.notice}>Current routing differs from the operator directory. The IP may have changed networks.</p>}
            {location?.source === "dbip" && <p className={styles.quiet}>No live location returned. The map uses the available saved and local estimates.</p>}
            <dl className={styles.details}>
              {rows.map(([source, label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value ?? (result.unavailable.includes(source) ? "Source unavailable" : "No record returned")}</dd></div>
              ))}
              {location?.timeZone && <div><dt>Estimated time zone</dt><dd>{location.timeZone}</dd></div>}
              {location?.network && location.source !== "dbip" && <div><dt>Matching location network</dt><dd>{location.network}</dd></div>}
              {location?.coveragePercent != null && <div><dt>IP space covered</dt><dd>{location.coveragePercent}% of the queried IP space</dd></div>}
              {location?.dataAsOf && <div><dt>Location data date</dt><dd>{location.dataAsOf}</dd></div>}
              {traits?.organization && <div><dt>IP organization · MaxMind</dt><dd>{traits.organization}</dd></div>}
              {traits?.isp && <div><dt>ISP · MaxMind</dt><dd>{traits.isp}</dd></div>}
              {traits?.domain && <div><dt>Network domain · MaxMind</dt><dd>{traits.domain}</dd></div>}
              {traits?.connection && <div><dt>Connection · MaxMind</dt><dd>{traits.connection}</dd></div>}
              {!!traits?.flags.length && <div><dt>Network signals · MaxMind</dt><dd>{traits.flags.join(", ")}</dd></div>}
              {registration?.country && <div><dt>Address registry country</dt><dd>{countries.of(registration.country) ?? registration.country}</dd></div>}
              {result.unavailable.includes("maxmind") && <div><dt>Direct MaxMind lookup</dt><dd>Source unavailable</dd></div>}
            </dl>
          </>
        ) : <p className={styles.quiet}>This address is private or reserved and has no public lookup.</p>)}
      </div>
    </div>
  );
}

function Fields({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className={styles.details}>
      {rows.map(([name, value]) => value ? <div key={name}><dt>{name}</dt><dd>{value}</dd></div> : null)}
    </dl>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }
  return (
    <button className={styles.copy} type="button" onClick={() => void copy()} aria-live="polite">
      {status === "copied" ? <FiCheck aria-hidden /> : <FiCopy aria-hidden />}
      {status === "copied" ? "copied" : status === "failed" ? "select text to copy" : label}
    </button>
  );
}

function Journey({ visit }: { visit: RecentVisit }) {
  const { sessionId, journey, position } = visit;
  if (!sessionId || !journey) return null;
  return (
    <div className={styles.journey}>
      <div>
        <strong>page {position} of {journey.count} in this tab</strong>
        <Link href={filterHref({ session: sessionId })}>All pages in this tab session</Link>
      </div>
      <ol aria-label="Page sequence">
        {journey.start > 0 && <li>…</li>}
        {journey.paths.map((path, index) => (
          <li key={index} aria-current={position === journey.start + index + 1 ? "step" : undefined}>
            {index > 0 && <FiArrowRight aria-hidden />}{path}
          </li>
        ))}
        {journey.start + journey.paths.length < journey.count && <li>…</li>}
      </ol>
    </div>
  );
}

export default function VisitDetails({ visit, open }: { visit: RecentVisit; open: boolean }) {
  const checks = useRef<LocalChecks>({});
  if (!open) return null;
  const { entry, ip, network, asn, address, proxyFlags } = visit;
  const evidence = sourceOf(visit);
  const referrer = visit.referrer ? visit.referrer + (visit.referrerPath ?? "") : null;
  const ipVersion = ip?.includes(":") ? "IPv6" : "IPv4";
  const proxyLabels = { tor: "Tor exit", vpn: "VPN", proxy: "Proxy", "res-proxy": "Residential proxy" };
  return (
    <div className={styles.expanded}>
      <Journey visit={visit} />
      <div className={styles.evidenceGrid}>
        <section>
          <h3>arrival</h3>
          <Fields rows={[
            ["Entry source", visit.source],
            ["Based on", entry && SOURCE_EVIDENCE_LABELS[entry.evidence]],
            ["Entry page", visit.landing],
            ["Entry referrer", entry?.referrer],
            [entry?.organizationVia ?? "Company page", visit.organization],
            ["Shared link · ref", visit.ref],
            ["UTM source", entry?.utmSource],
            ["UTM medium", entry?.utmMedium],
            ["Campaign", visit.campaign],
            ["This page", visit.path],
            ["Previous page", visit.previousPath],
            ["This view’s referrer", referrer && referrer !== entry?.referrer ? referrer : null],
            ["This view’s source", evidence.label !== visit.source ? evidence.label : null],
            ["This view’s ref tag", visit.refTag !== visit.ref && visit.refTag],
            ["This view’s UTM source", visit.utmSource !== entry?.utmSource && visit.utmSource],
            ["This view’s UTM medium", visit.utmMedium !== entry?.utmMedium && visit.utmMedium],
            ["This view’s campaign", visit.utmCampaign !== visit.campaign && visit.utmCampaign],
            ["Click parameter", visit.clickMarker],
            ["Earlier link tag", visit.tag],
            ["In-app browser", reportedApp(visit.agent)?.label],
          ]} />
          {visit.sourceKey === "unknown" && <p className={styles.quiet}>{entry
            ? "No referring site or usable link tag was shared. This could be a bookmark, a typed address or a private link."
            : "No matching entry was retained for this page. Other visits from the same IP are kept separate."}</p>}
          <h3>view evidence</h3>
          <Fields rows={[
            ["Traffic", visit.trafficLabel],
            ["Navigation", visit.navigation && NAVIGATION_LABELS[visit.navigation]],
            ["Host", visit.requestedHost],
            ["Recorded (UTC)", visit.iso],
            ["User agent", visit.agent ?? "Not recorded"],
          ]} />
        </section>
        <section>
          <h3>connection</h3>
          <Fields rows={[
            [ip ? ipVersion : "IP address", ip ? <><code>{ip}</code> <CopyButton label="copy IP" value={ip} /></> : "No single trusted address"],
            ["Supplied by", visit.ipHeader === "socket" || visit.ipSource === "socket" ? "Server socket" : visit.ipHeader ? `Vercel · ${visit.ipHeader}` : visit.ipSource],
            ["Operator", network ? <Link href={filterHref({ network, traffic: "all" })}>{network}</Link> : ip && visit.publicIp ? "Unmatched" : null],
            ["Network number", asn && `AS${asn} · ${visit.networkSource}`],
            ["Network type", visit.privateRelay ? "iCloud Private Relay · Apple" : visit.type && !proxyFlags?.length && `${visit.type} · OpenASN`],
            ["At capture · Vercel", proxyFlags?.map((flag) => proxyLabels[flag]).join(", ")],
            ["Location at capture", locationLabel(visit)],
            ["Time zone", visit.captureTimeZone],
            ["Retained activity", address && <Link href={filterHref({ address, traffic: "all" })}>{visit.addressViews} {visit.addressViews === 1 ? "record" : "records"} from this IP</Link>],
          ]} />
          {visit.alternateAsn && <p className={styles.notice}>OpenASN reported AS{visit.alternateAsn}. The directories disagree, so the OpenASN type is omitted.</p>}
          {visit.privateRelay && <p className={styles.notice}>This IP appears in Apple’s relay list. The network and location describe the relay exit.</p>}
          {network && <p className={styles.quiet}>The operator carries the connection. Shared addresses can serve many people and don’t establish employment.</p>}
          {ip && !visit.publicIp && <p className={styles.quiet}>Private or reserved address. Public lookup is disabled.</p>}
          {ip && visit.publicIp && <AddressLookup visit={visit} checks={checks} />}
        </section>
      </div>
    </div>
  );
}
