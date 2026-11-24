import { useRef, useState } from "react";
import { FiMinus, FiPlus, FiRotateCcw } from "react-icons/fi";
import type { IpLookupResult } from "@/lib/visits/ipLookup";
import styles from "@/styles/visits.module.css";
import countries from "./countries.json";
import referenceCities from "./referenceCities.json";

type Location = Pick<NonNullable<IpLookupResult["location"]>, "city" | "country" | "coordinates"> & {
  region: string | null;
  accuracyRadiusKm: number | null;
};
type View = { x: number; y: number; scale: number };
const MAX_ZOOM = 48;
const EARTH_RADIUS_KM = 6371;
const RAD = Math.PI / 180;

// Natural Earth v5.1.2, 1:110m admin-0 countries, projected as longitude and negative latitude.
const boundaries = Object.entries(countries);
const countryViews = new Map(boundaries);
const grid = "M-180 0H180 M-180 -30H180 M-180 30H180 M-180 -60H180 M-180 60H180 M0 -90V90 M-60 -90V90 M60 -90V90 M-120 -90V90 M120 -90V90";
const names = new Intl.DisplayNames("en", { type: "region" });

function radiusOutline({ latitude, longitude }: NonNullable<Location["coordinates"]>, km: number) {
  const latitudeRad = latitude * RAD;
  const distance = Math.min(Math.PI, km / EARTH_RADIUS_KM);
  const points: [number, number][] = [];
  let previousX = longitude;
  for (let step = 0; step <= 72; step++) {
    const bearing = step * Math.PI / 36;
    const nextLat = Math.asin(Math.max(-1, Math.min(1,
      Math.sin(latitudeRad) * Math.cos(distance) + Math.cos(latitudeRad) * Math.sin(distance) * Math.cos(bearing),
    )));
    const rawX = longitude + Math.atan2(
      Math.sin(bearing) * Math.sin(distance) * Math.cos(latitudeRad),
      Math.cos(distance) - Math.sin(latitudeRad) * Math.sin(nextLat),
    ) / RAD;
    const x = rawX + 360 * Math.round((previousX - rawX) / 360);
    points.push([x, -nextLat / RAD]);
    previousX = x;
  }
  const firstX = points[0][0];
  if (Math.abs(previousX - firstX) > 180) {
    const poleY = latitude >= 0 ? -90 : 90;
    points.push([previousX, poleY], [firstX, poleY]);
  }
  return "M" + points.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join("L") + "Z";
}

function nearbyCities(view: View, location: Location) {
  const width = 360 / view.scale;
  const height = 180 / view.scale;
  const labels: typeof referenceCities = [];
  if (view.scale < 4) return labels;
  const marker = location.coordinates;
  for (const city of referenceCities) {
    if (Math.abs(city.longitude - view.x) > width * .40 || Math.abs(-city.latitude - view.y) > height * .4) continue;
    if (marker && Math.abs(city.longitude - marker.longitude) < width * .13 && Math.abs(city.latitude - marker.latitude) < height * .12) continue;
    if (labels.some((other) => Math.abs(city.longitude - other.longitude) < width * .18 && Math.abs(city.latitude - other.latitude) < height * .10)) continue;
    labels.push(city);
    if (labels.length === 7) break;
  }
  return labels;
}

function clampView({ x, y, scale }: View) {
  const dx = 180 / scale;
  const dy = 90 / scale;
  return {
    x: Math.max(-180 + dx, Math.min(x, 180 - dx)),
    y: Math.max(-90 + dy, Math.min(y, 90 - dy)),
    scale,
  };
}

export default function VisitLocationMap({ location, source }: { location: Location; source: string }) {
  const { city, region, country, coordinates, accuracyRadiusKm } = location;
  const countryName = names.of(country) ?? country;
  const countryView = countryViews.get(country);
  const label = [...new Set([city, region, countryName].filter(Boolean))].join(", ");
  const scale = accuracyRadiusKm && coordinates
    ? Math.max(2, Math.min(24, 6600 * Math.cos(coordinates.latitude * RAD) / accuracyRadiusKm))
    : 10;
  const initial = clampView(coordinates
    ? { x: coordinates.longitude, y: -coordinates.latitude, scale }
    : { x: 0, y: 0, scale: 1 });
  const [view, setView] = useState(initial);
  const drag = useRef<{ id: number; startX: number; startY: number; view: View; units: number } | null>(null);
  const width = 360 / view.scale;
  const height = 180 / view.scale;
  const radius = coordinates && accuracyRadiusKm ? radiusOutline(coordinates, accuracyRadiusKm) : null;

  function zoom(factor: number) {
    setView((current) => {
      const scale = Math.max(1, Math.min(MAX_ZOOM, current.scale * factor));
      if (current.scale === 1 && coordinates) return clampView({ x: coordinates.longitude, y: -coordinates.latitude, scale });
      if (current.scale === 1 && countryView) return clampView({ x: countryView.x, y: countryView.y, scale });
      return clampView({ ...current, scale });
    });
  }

  return (
    <figure className={styles.locationMap}>
      <figcaption>
        <strong>{label}</strong>
        <span>{coordinates ? (accuracyRadiusKm ? `${accuracyRadiusKm.toLocaleString("en-CA")} km estimated radius` : "Approximate point · radius unavailable") : "Country outline"} · {source}</span>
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
          {radius && [-360, 0, 360].map((offset) => (
            <path key={offset} d={radius} transform={`translate(${offset} 0)`} className={styles.mapAccuracy} />
          ))}
          {nearbyCities(view, location).map((city) => (
            <g key={`${city.name}:${city.longitude}`} aria-hidden="true" transform={`translate(${city.longitude} ${-city.latitude}) scale(${1 / view.scale})`}>
              <circle className={styles.mapCity} r="1.2" />
              <text className={styles.mapCityLabel} x="3" y="1.65">{city.name}</text>
            </g>
          ))}
          {coordinates && (
            <g transform={`translate(${coordinates.longitude} ${-coordinates.latitude}) scale(${1 / view.scale})`}>
              <circle className={styles.mapMarker} r="3.2" />
              <path className={styles.mapReticle} d="M-7 0h2.2 M4.8 0H7 M0-7v2.2 M0 4.8V7" />
            </g>
          )}
        </svg>
        <div className={styles.mapControls} aria-label="Map controls" role="group">
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1.6)} disabled={view.scale >= MAX_ZOOM}><FiPlus aria-hidden /></button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.6)} disabled={view.scale <= 1}><FiMinus aria-hidden /></button>
          <button type="button" aria-label="Reset map view" onClick={() => setView(initial)}><FiRotateCcw aria-hidden /></button>
        </div>
      </div>
      <small>{!coordinates && !countryView ? "Country outline unavailable at this map scale. " : ""}Natural Earth boundaries and reference cities</small>
    </figure>
  );
}
