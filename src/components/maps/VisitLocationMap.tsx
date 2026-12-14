import { memo, useEffect, useRef, useState, type PointerEvent } from "react";
import { FiMaximize2, FiMinus, FiPlus, FiRotateCcw, FiX } from "react-icons/fi";
import type { IpLocation } from "@/lib/visits/ipLookup";
import { cityLabels, useAtlas, type TileData } from "./atlas";
import {
  centeredView, EXTENT, GRID, limitView, MAX_SCALE, project, radiusPath, scaleBar, screenPoint, visibleTiles, zoom,
  type Point, type Size, type View,
} from "./mapGeometry";
import styles from "@/styles/visitMap.module.css";

type Location = Pick<IpLocation, "city" | "country" | "coordinates" | "region" | "accuracyRadiusKm">;
type Props = { location: Location; source: string };
const names = new Intl.DisplayNames("en", { type: "region" });

const Geography = memo(function Geography({ data, country, roads }: { data: TileData; country: string; roads: boolean }) {
  if (data.countries) return data.countries.map(([code, d], index) => (
    <path key={index} d={d} className={code === country ? styles.selected : styles.country} />
  ));
  return (
    <>
      {data.land && <path className={styles.land} d={data.land} />}
      {data.rivers && <path className={styles.river} d={data.rivers} />}
      {data.lakes && <path className={styles.lake} d={data.lakes} />}
      {roads && data.roads && <path className={styles.road} d={data.roads} />}
      {data.highways && <path className={styles.highway} d={data.highways} />}
      {data.states && <path className={styles.state} d={data.states} />}
      {data.borders && <path className={styles.border} d={data.borders} />}
    </>
  );
});

function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 480, height: 320 });
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width && contentRect.height) setSize({ width: contentRect.width, height: contentRect.height });
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}

function MapContent({ location, source, expanded, toggle }: Props & { expanded: boolean; toggle: () => void }) {
  const { city, region, country, coordinates, accuracyRadiusKm } = location;
  const label = [...new Set([city, region, names.of(country) ?? country].filter(Boolean))].join(", ");
  const { ref, size } = useSize();
  const [position, setPosition] = useState<View | null>(null);
  const drag = useRef<{ id: number; start: Point; view: View } | null>(null);
  const center = coordinates ? project(coordinates) : null;
  const world = limitView({ x: .5, y: .43, scale: 0 }, size);
  const initial = center ? centeredView(center, size, accuracyRadiusKm ? Math.max(32, accuracyRadiusKm * 3) : 100) : world;
  const view = position ? limitView(position, size) : initial;
  const overview = view.scale < 6400;
  const visible = visibleTiles(view, size, overview ? 1 : GRID);
  const { tiles, loading, failed, retry } = useAtlas(visible, overview);
  const marker = center && screenPoint(center, view, size);
  const cities = cityLabels(tiles, size, marker, overview);
  const radius = coordinates && accuracyRadiusKm ? radiusPath(coordinates, accuracyRadiusKm, view, size) : null;
  const bar = scaleBar(view);
  const boundary = tiles[0]?.data.countries?.find(([code]) => code === country);
  const canPan = view.scale > world.scale || size.width !== size.height;

  function changeZoom(factor: number, anchor?: Point) {
    const start = !position && !center && boundary && factor > 1 && !anchor
      ? { ...view, x: boundary[2], y: boundary[3] } : view;
    setPosition(zoom(start, size, factor, anchor));
  }

  function pan(event: PointerEvent<SVGSVGElement>) {
    const moving = drag.current;
    if (!moving || moving.id !== event.pointerId) return;
    setPosition(limitView({
      ...moving.view,
      x: moving.view.x - (event.clientX - moving.start.x) / moving.view.scale,
      y: moving.view.y - (event.clientY - moving.start.y) / moving.view.scale,
    }, size));
  }

  return (
    <figure className={styles.map}>
      <figcaption>
        <div>
          <strong>{label}</strong>
          <span>{coordinates ? (accuracyRadiusKm ? `${accuracyRadiusKm.toLocaleString("en-CA")} km estimated radius` : "City estimate · radius unavailable") : "Country only"} · {source}</span>
        </div>
        <button type="button" aria-label={expanded ? "Close enlarged map" : "Enlarge map"} onClick={toggle}>
          {expanded ? <FiX aria-hidden /> : <FiMaximize2 aria-hidden />}
        </button>
      </figcaption>
      <div className={styles.viewport} ref={ref}>
        <svg
          className={styles.canvas}
          viewBox={`0 0 ${size.width} ${size.height}`}
          role="img"
          aria-label={`Estimated network location in ${label}. Use arrow keys to pan, plus and minus to zoom, and Home to reset.`}
          tabIndex={0}
          onKeyDown={(event) => {
            const offsets: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
            const offset = offsets[event.key];
            if (offset) setPosition(limitView({ ...view, x: view.x + offset[0] * size.width / view.scale / 6, y: view.y + offset[1] * size.height / view.scale / 6 }, size));
            else if (event.key === "+" || event.key === "=") changeZoom(2);
            else if (event.key === "-") changeZoom(.5);
            else if (event.key === "Home") setPosition(null);
            else return;
            event.preventDefault();
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0 || !canPan) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, start: { x: event.clientX, y: event.clientY }, view };
          }}
          onPointerMove={pan}
          onLostPointerCapture={() => { drag.current = null; }}
          onDoubleClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            changeZoom(2, { x: event.clientX - box.left - size.width / 2, y: event.clientY - box.top - size.height / 2 });
          }}
        >
          {tiles.map(({ key, x, y, side, data }) => (
            <svg key={key} x={x} y={y} width={side + .3} height={side + .3} overflow="hidden">
              <g transform={`scale(${side / (overview ? 16384 : EXTENT)})`}>
                <Geography data={data} country={country} roads={view.scale >= 23_000} />
              </g>
            </svg>
          ))}
          {radius && [-view.scale, 0, view.scale].map((x) => <path key={x} transform={`translate(${x} 0)`} className={styles.accuracy} d={radius} />)}
          {cities.map(({ x, y, name, rank, offset }) => (
            <g key={`${name}-${x}-${y}`} className={styles.city} transform={`translate(${x} ${y})`} data-major={rank >= 55}>
              <circle r={rank >= 55 ? 2.8 : 2} />
              <text x={offset} y={4}>{name}</text>
            </g>
          ))}
          {marker && (
            <g className={styles.marker} transform={`translate(${marker.x} ${marker.y})`}>
              <circle r="12" opacity=".2" /><circle r="6" />
            </g>
          )}
        </svg>
        {(loading || failed) && <div className={styles.status} role="status">
          {loading ? "Loading map…" : <button type="button" onClick={retry}>Map unavailable · retry</button>}
        </div>}
        <div className={styles.scale}><span>{bar.label}</span><i style={{ width: bar.pixels }} /></div>
        <div className={styles.controls} role="group" aria-label="Map controls">
          <button type="button" aria-label="Zoom out" onClick={() => changeZoom(.5)} disabled={view.scale <= world.scale}><FiMinus aria-hidden /></button>
          <button type="button" aria-label="Zoom in" onClick={() => changeZoom(2)} disabled={view.scale >= MAX_SCALE}><FiPlus aria-hidden /></button>
          <button type="button" aria-label="Reset map view" onClick={() => setPosition(null)}><FiRotateCcw aria-hidden /></button>
        </div>
      </div>
      {coordinates && center && <div className={styles.shortcuts}>
        <div role="group" aria-label="Map extent">
          <button type="button" onClick={() => setPosition(centeredView(center, size, 32))}>city</button>
          <button type="button" onClick={() => setPosition(centeredView(center, size, 540))}>region</button>
          <button type="button" onClick={() => setPosition({ ...world, x: center.x })}>world</button>
        </div>
        <code title="Coordinates supplied by the IP location provider">{coordinates.latitude}°, {coordinates.longitude}°</code>
      </div>}
      <small>
        {!coordinates && overview && !loading && !boundary && "No country outline available. "}
        <a href="https://www.naturalearthdata.com/" rel="noreferrer">Natural Earth</a> · cities from <a href="https://www.geonames.org/" rel="noreferrer">GeoNames</a>
        {" "}(<a href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer">CC BY 4.0</a>)
      </small>
    </figure>
  );
}

export default function VisitLocationMap(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <MapContent {...props} expanded={false} toggle={() => {
        dialog.current?.showModal();
        setOpen(true);
      }} />
      <dialog className={styles.dialog} ref={dialog} aria-label="Enlarged IP location map" onClose={() => setOpen(false)}>
        {open && <MapContent {...props} expanded toggle={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}
