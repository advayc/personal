import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FiMaximize2, FiX } from "react-icons/fi";
import type { PlacePoint } from "@/lib/visits/dashboard";
import { filterHref, type Filters } from "@/lib/visits/filters";
import { LOCATION_SOURCES, locationLabel, type Estimate } from "@/lib/visits/locationEvidence";
import { AtlasCanvas, type Pin } from "./AtlasCanvas";
import { distanceKm, project, type View } from "./mapGeometry";
import styles from "@/styles/visitMap.module.css";

type FrameProps = {
  title: string;
  caption: string;
  pins: Pin[];
  country?: string;
  selectPlace?: (label: string) => void;
  children: ReactNode;
  selection: string;
};

function MapFrame({ title, caption, pins, country, selectPlace, children, selection }: FrameProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const expand = useRef<HTMLButtonElement>(null);
  const [inlineHeight, setInlineHeight] = useState(0);
  const open = inlineHeight > 0;
  // Share the user's pan and zoom between the inline map and the enlarged one.
  const [camera, setCamera] = useState<{ selection: string; view: View | null; streets: boolean }>();
  const position = camera?.selection === selection ? camera.view : null;
  const streets = camera?.selection === selection && camera.streets;
  // Changing the area or provider requires a fresh choice to load outside tiles.
  if (camera && camera.selection !== selection) setCamera(undefined);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  function figure(enlarged: boolean) {
    return (
      <figure className={styles.map} data-streets={streets || undefined} style={!enlarged && open ? { height: inlineHeight } : undefined}>
        <figcaption>
          <div><strong>{title}</strong><span>{caption}</span></div>
          {enlarged
            ? <button type="button" aria-label="Close enlarged map" onClick={() => dialog.current?.close()}><FiX aria-hidden /></button>
            : <button type="button" aria-label="Enlarge map" ref={expand} onClick={(event) => {
              setInlineHeight(event.currentTarget.closest("figure")!.offsetHeight);
            }}><FiMaximize2 aria-hidden /></button>}
        </figcaption>
        {open && !enlarged ? <div className={styles.viewport} /> : <>
          <AtlasCanvas label={title} pins={pins} country={country} position={position}
            setPosition={(view) => setCamera({ selection, view, streets })} selectPlace={selectPlace}
            streets={streets} toggleStreets={() => setCamera((last) => ({
              selection, view: last?.selection === selection ? last.view : null, streets: !streets,
            }))} />
          {children}
          <small>
            <a href="https://www.naturalearthdata.com/" rel="noreferrer">Natural Earth</a> · cities from <a href="https://www.geonames.org/" rel="noreferrer">GeoNames</a>
            {" "}(<a href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer">CC BY 4.0</a>)
          </small>
        </>}
      </figure>
    );
  }

  return (
    <>
      {figure(false)}
      <dialog className={styles.dialog} ref={dialog} aria-label="Enlarged location map" onClose={() => {
        setInlineHeight(0);
        expand.current?.focus({ preventScroll: true });
      }}>
        {open && figure(true)}
      </dialog>
    </>
  );
}

export function VisitPlacesMap({ places, total, filters }: { places: PlacePoint[]; total: number; filters: Filters }) {
  const [focus, setFocus] = useState("");
  const counts = new Map<string, number>();
  let mapped = 0;
  for (const [label, , , count] of places) {
    counts.set(label, (counts.get(label) ?? 0) + count);
    mapped += count;
  }
  const current = counts.has(focus) ? focus : "";
  const pins = places.filter(([label]) => !current || current === label).map(([label, latitude, longitude, count]) => {
    const coordinates = { latitude, longitude };
    return { label, coordinates, point: project(coordinates), count };
  });
  if (!mapped) return <p className={styles.unmapped}>No city coordinates are available from this source for these visits.</p>;
  const count = current ? counts.get(current) : mapped;
  const source = filters.geo ? LOCATION_SOURCES.dbip : LOCATION_SOURCES.capture;
  const caption = current ? `${count} mapped ${count === 1 ? "record" : "records"} · ${source}`
    : `${mapped} of ${total} records mapped · ${counts.size} ${counts.size === 1 ? "place" : "places"} · ${source}`;
  return (
    <MapFrame title={current || "Estimated network locations"} caption={caption} pins={pins} selection={current} selectPlace={setFocus}>
      <div className={styles.places}>
        <select aria-label="Focus map on a place" value={current} onChange={(event) => setFocus(event.target.value)}>
          <option value="">All mapped places</option>
          {[...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([place, n]) =>
            <option key={place} value={place}>{place} ({n})</option>)}
        </select>
        {current ? <>
          <button type="button" onClick={() => setFocus("")}>show all</button>
          <Link href={filterHref(filters, { place: current })} prefetch={false}>filter visits</Link>
        </> : <span>Select a count to explore. Each record is one view or request.</span>}
      </div>
    </MapFrame>
  );
}

function extent(estimate: Estimate) {
  if (estimate.accuracyRadiusKm) return `${estimate.accuracyRadiusKm.toLocaleString("en-CA")} km estimated radius`;
  if (estimate.coordinates) return "City estimate · radius unavailable";
  if (estimate.city) return "City reported without coordinates";
  return estimate.region ? "Region only" : "Country only";
}

function separation(km: number) {
  return km < 1 ? "less than 1 km" : `about ${Math.round(km).toLocaleString("en-CA")} km`;
}

function comparison(pins: Pin[], sourceCount: number) {
  if (pins.length < 2) return `${pins.length} of ${sourceCount} sources supplied coordinates`;
  const distances = pins.flatMap((pin, i) => pins.slice(i + 1).map((other) => distanceKm(pin.coordinates, other.coordinates)));
  return `${pins.length} mapped estimates · ${pins.length > 2 ? "furthest pair " : ""}${separation(Math.max(...distances))} apart`;
}

export default function VisitLocationMap({ estimates }: { estimates: Estimate[] }) {
  const [source, setSource] = useState<Estimate["source"] | null>(null);
  const rows = estimates.map((value, index) => ({ ...value, label: locationLabel(value), letter: "ABC"[index] }));
  const base = rows.find((row) => row.coordinates);
  const active = rows.find((row) => row.source === source) ?? (rows.length === 1 || !base ? rows[0] : null);
  const pins: Pin[] = (active ? [active] : rows).flatMap(({ label, letter, coordinates, accuracyRadiusKm }) =>
    coordinates ? [{ label, coordinates, point: project(coordinates), count: 1, radius: accuracyRadiusKm, letter }] : []);
  const sameCity = base?.city && rows.every((row) => row.country === base.country && row.city === base.city);
  const title = active?.label ?? (sameCity ? locationLabel({ ...base, region: null }) : "Compare IP estimates");
  const caption = active ? `${LOCATION_SOURCES[active.source]} · ${extent(active)}`
    : comparison(pins, rows.length);
  const countries = new Set(rows.map((row) => row.country));
  return (
    <MapFrame title={title} caption={caption} pins={pins} country={active?.country}
      selection={active?.source ?? rows.map((row) => row.source).join(",")}>
      {rows.length > 1 && <div className={styles.estimates} role="group" aria-label="Map location estimate">
        {base && <button type="button" className={styles.compare} aria-pressed={!active} onClick={() => setSource(null)}>compare estimates</button>}
        {rows.map((row) => {
          const distance = base?.coordinates && row !== base && row.coordinates
            && separation(distanceKm(base.coordinates, row.coordinates));
          return (
            <button key={row.source} type="button" aria-pressed={row === active} onClick={() => setSource(row.source)}>
              <b data-pin={row.letter}>{row.letter}</b>
              <span>
                <strong>{LOCATION_SOURCES[row.source]}</strong> · {row.label}
                <span>{extent(row)}{distance && ` · ${distance} from ${base.letter}`}</span>
              </span>
            </button>
          );
        })}
      </div>}
      {countries.size > 1 && <p className={styles.warning}>The sources disagree on the country. Each estimate is shown separately.</p>}
    </MapFrame>
  );
}
