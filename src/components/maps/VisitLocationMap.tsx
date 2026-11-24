import { useRef, useState } from "react";
import { FiMinus, FiPlus, FiRotateCcw } from "react-icons/fi";
import type { IpLookupResult } from "@/lib/visits/ipLookup";
import styles from "@/styles/visits.module.css";
import countries from "./countries.json";

type Location = NonNullable<IpLookupResult["location"]>;
type View = { x: number; y: number; scale: number };

// Natural Earth v5.1.2, 1:110m admin-0 countries, projected as longitude and negative latitude.
const boundaries = Object.entries(countries);
const countryViews = new Map(boundaries);
const grid = "M-180 0H180 M-180 -30H180 M-180 30H180 M-180 -60H180 M-180 60H180 M0 -90V90 M-60 -90V90 M60 -90V90 M-120 -90V90 M120 -90V90";
const names = new Intl.DisplayNames("en", { type: "region" });

function clampView({ x, y, scale }: View) {
  const dx = 180 / scale;
  const dy = 90 / scale;
  return {
    x: Math.max(-180 + dx, Math.min(x, 180 - dx)),
    y: Math.max(-90 + dy, Math.min(y, 90 - dy)),
    scale,
  };
}

export default function VisitLocationMap({ location }: { location: Location }) {
  const { city, country, coordinates } = location;
  const countryName = names.of(country) ?? country;
  const countryView = countryViews.get(country);
  const label = coordinates ? [city, countryName].filter(Boolean).join(", ") : countryName;
  const initial = clampView(coordinates
    ? { x: coordinates.longitude, y: -coordinates.latitude, scale: 4 }
    : { x: 0, y: 0, scale: 1 });
  const [view, setView] = useState(initial);
  const drag = useRef<{ id: number; startX: number; startY: number; view: View; units: number } | null>(null);
  const width = 360 / view.scale;
  const height = 180 / view.scale;

  function zoom(factor: number) {
    setView((current) => {
      const scale = Math.max(1, Math.min(12, current.scale * factor));
      if (current.scale === 1 && coordinates) return clampView({ x: coordinates.longitude, y: -coordinates.latitude, scale });
      if (current.scale === 1 && countryView) return clampView({ x: countryView.x, y: countryView.y, scale });
      return clampView({ ...current, scale });
    });
  }

  return (
    <figure className={styles.locationMap}>
      <figcaption>
        <strong>{label}</strong>
        <span>{coordinates ? "Approximate city · GeoLite2" : "Country view · GeoLite2"}</span>
      </figcaption>
      <div className={styles.mapViewport}>
        <svg
          className={view.scale > 1 ? `${styles.mapCanvas} ${styles.mapPannable}` : styles.mapCanvas}
          viewBox={`${view.x - width / 2} ${view.y - height / 2} ${width} ${height}`}
          role="img"
          aria-label={`Map of the estimated IP location in ${label}. Use arrow keys to pan.`}
          tabIndex={0}
          onKeyDown={(event) => {
            const offsets: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
            const offset = offsets[event.key];
            if (!offset) return;
            event.preventDefault();
            setView((current) => clampView({ ...current, x: current.x + offset[0] * width / 8, y: current.y + offset[1] * height / 8 }));
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0 || view.scale === 1) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, view, units: width / event.currentTarget.getBoundingClientRect().width };
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (!start || start.id !== event.pointerId) return;
            setView(clampView({
              ...start.view,
              x: start.view.x - (event.clientX - start.startX) * start.units,
              y: start.view.y - (event.clientY - start.startY) * start.units,
            }));
          }}
          onLostPointerCapture={() => { drag.current = null; }}
        >
          <path className={styles.mapGrid} d={grid} />
          {boundaries.map(([code, { path }]) => (
            <path key={code} className={code === country ? styles.mapCountryActive : styles.mapCountry} d={path} />
          ))}
          {coordinates && <circle className={styles.mapMarker} cx={coordinates.longitude} cy={-coordinates.latitude} r={2.6 / view.scale} />}
        </svg>
        <div className={styles.mapControls} aria-label="Map controls" role="group">
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1.6)} disabled={view.scale >= 12}><FiPlus aria-hidden /></button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.6)} disabled={view.scale <= 1}><FiMinus aria-hidden /></button>
          <button type="button" aria-label="Reset map view" onClick={() => setView(initial)}><FiRotateCcw aria-hidden /></button>
        </div>
      </div>
      <small>{!coordinates && !countryView ? "Country outline unavailable at this map scale. " : ""}Natural Earth boundaries</small>
    </figure>
  );
}
