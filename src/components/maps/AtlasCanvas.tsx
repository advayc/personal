import { memo, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { FiMinus, FiPlus, FiRotateCcw } from "react-icons/fi";
import { cityLabels, cityPriorities, useAtlas, type TileData } from "./atlas";
import { useStreetLayer } from "./StreetLayer";
import {
  centeredView, clusterPoints, COUNTRY_SCALE, countryView, estimateBounds, EXTENT, fitPoints, GRID, limitView, MAX_SCALE, radiusPath, scaleBar, screenPoint, visibleTiles, zoom,
  type Coordinates, type MapPoint, type Point, type Size, type View,
} from "./mapGeometry";
import styles from "@/styles/visitMap.module.css";

export type Pin = MapPoint & {
  coordinates: Coordinates;
  radius?: number | null;
  letter?: string;
};

type Props = {
  label: string;
  pins: Pin[];
  country?: string;
  position: View | null;
  setPosition: (next: View | null) => void;
  selectPlace?: (label: string) => void;
  streets: boolean;
  toggleStreets: () => void;
};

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

export function AtlasCanvas({ label, pins, country = "", position, setPosition, selectPlace, streets, toggleStreets }: Props) {
  const { ref, size } = useSize();
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<View | null>(null);
  const maxScale = pins.length ? MAX_SCALE : COUNTRY_SCALE;
  const world = limitView({ x: .5, y: .5, scale: 0 }, size);
  const initial = useMemo(() => fitPoints(pins.flatMap((p) => p.radius ? estimateBounds(p.coordinates, p.radius) : [p.point]), size, 64), [pins, size]);
  const requested = position ? limitView(position, size) : initial;
  const overview = !pins.length || requested.scale < 6400;
  const visible = visibleTiles(requested, size, overview ? 1 : GRID);
  const atlas = useAtlas(visible, overview);
  const { loading, failed, retry } = atlas;
  const worldData = atlas.tiles[0]?.data;
  const boundary = worldData?.countries?.find(([code]) => code === country);
  const outline = !pins.length && boundary?.[1];
  const frame = useMemo(() => outline ? countryView(outline, size) : null, [outline, size]);
  const view = frame && !position ? frame : requested;
  const tiles = frame && !position ? visibleTiles(view, size, 1).map((tile) => ({ ...tile, data: worldData })) : atlas.tiles;
  const street = useStreetLayer(view, size, streets);
  const groups = clusterPoints(pins, view, size, selectPlace ? 42 : 28);
  const gutter = Math.max(0, (size.width - view.scale) / 2);
  const preferred = useMemo(() => cityPriorities(pins.map((pin) => pin.label.split(",")[0])), [pins]);
  const labels = street.ready ? [] : cityLabels(tiles, size, groups.map((group) => ({
    ...group, radius: selectPlace ? 21 : group.indices.length > 1 ? 24 : 14,
  })), overview, preferred, gutter);
  const bar = scaleBar(view);
  const focus = pins.length === 1 ? pins[0] : null;
  const close = focus?.point ?? (initial.scale >= 32768 ? initial : null);

  function changeZoom(factor: number, anchor?: Point) {
    setPosition(zoom(view, size, factor, anchor, maxScale));
  }

  function handleMove(event: PointerEvent<SVGSVGElement>) {
    const active = pointers.current;
    const previous = active.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    active.set(event.pointerId, next);
    const other = [...active.entries()].find(([id]) => id !== event.pointerId)?.[1];
    // Consecutive touch events can arrive before React paints the last movement.
    let moved = gesture.current ?? view;
    if (other) {
      const box = event.currentTarget.getBoundingClientRect();
      const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
      const newDistance = Math.hypot(next.x - other.x, next.y - other.y);
      if (oldDistance > 1 && newDistance > 1) {
        moved = zoom(moved, size, newDistance / oldDistance, {
          x: (previous.x + other.x - box.width) / 2 - box.left,
          y: (previous.y + other.y - box.height) / 2 - box.top,
        }, maxScale);
      }
    }
    const step = (other ? 2 : 1) * moved.scale;
    gesture.current = limitView({ ...moved, x: moved.x - (next.x - previous.x) / step, y: moved.y - (next.y - previous.y) / step }, size);
    setPosition(gesture.current);
  }

  function handleGroup(indices: number[]) {
    const points = indices.map((i) => pins[i]);
    if (points.every((p) => p.label === points[0].label)) return selectPlace?.(points[0].label);
    setPosition(fitPoints(points.map((p) => p.point), size, 1));
  }

  return (
    <>
      <div className={styles.viewport} ref={ref}>
        {street.layer}
        <svg
          className={styles.canvas}
          viewBox={`0 0 ${size.width} ${size.height}`}
          role="img"
          aria-label={`${label}. Use arrow keys to pan, plus and minus to zoom, and Home to reset.`}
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
            if (event.button !== 0 || pointers.current.size >= 2) return;
            if (!pointers.current.size) gesture.current = view;
            event.currentTarget.setPointerCapture(event.pointerId);
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          }}
          onPointerMove={handleMove}
          onLostPointerCapture={(event) => pointers.current.delete(event.pointerId)}
          onDoubleClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            changeZoom(2, { x: event.clientX - box.left - size.width / 2, y: event.clientY - box.top - size.height / 2 });
          }}
        >
          <g style={{ clipPath: gutter ? `inset(0 ${gutter}px)` : undefined }}>
            {!street.ready && tiles.map(({ key, x, y, side, data }) => (
              <svg key={key} x={x} y={y} width={side + .3} height={side + .3} overflow="hidden">
                <g transform={`scale(${side / (overview ? 16384 : EXTENT)})`}>
                  <Geography data={data} country={country} roads={view.scale >= 23_000} />
                </g>
              </svg>
            ))}
            {pins.map((pin, index) => {
              if (!pin.radius) return null;
              const d = radiusPath(pin.coordinates, pin.radius, view, size);
              return <g key={index} data-pin={pin.letter}>
                {[-view.scale, 0, view.scale].map((x) => <path key={x} transform={`translate(${x} 0)`} className={styles.accuracy} d={d} />)}
              </g>;
            })}
          </g>
          {labels.map(({ x, y, name, rank, dx, dy, anchor }) => (
            <g key={`${name}-${x}-${y}`} className={styles.city} transform={`translate(${x} ${y})`} data-major={rank >= 55}>
              <circle r={rank >= 55 ? 2.8 : 2} />
              <text x={dx} y={dy + 4} textAnchor={anchor}>{name}</text>
            </g>
          ))}
          {!selectPlace && groups.map(({ indices, x, y }) => {
            const letters = indices.map((i) => pins[i].letter).join("");
            const width = letters.length > 1 ? letters.length * 9 + 11 : 22;
            const dy = street.ready ? (y < 50 ? 33 : -33) : 0;
            return (
              <g key={letters} className={styles.marker} data-pin={letters} transform={`translate(${x} ${y})`}>
                {street.ready && indices.map((index) => {
                  const pin = pins[index];
                  const point = screenPoint(pin.point, view, size);
                  return <g key={pin.letter} data-pin={pin.letter}>
                    <line x1={point.x - x} y1={point.y - y} y2={dy} />
                    <circle cx={point.x - x} cy={point.y - y} r="4" />
                  </g>;
                })}
                <rect x={-width / 2} width={width} y={dy - 11} height="22" rx="11" />
                <text y={dy + 4} textAnchor="middle">{letters}</text>
              </g>
            );
          })}
        </svg>
        {selectPlace && groups.map(({ indices, x, y, count }) => {
          const names = new Set(indices.map((i) => pins[i].label));
          const title = names.size === 1 ? pins[indices[0]].label : `Zoom to ${names.size} places`;
          return (
            <button key={indices[0]} type="button" className={styles.bubble}
              style={{ left: x, top: y }} title={title} aria-label={`${title} · ${count} ${count === 1 ? "record" : "records"}`}
              onClick={() => handleGroup(indices)}>{count}</button>
          );
        })}
        {street.ready && <a className={styles.attribution} href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">© OpenStreetMap contributors</a>}
        {!street.ready && (street.loading || loading || failed) && <div className={styles.status} role="status">
          {street.loading ? "Loading streets…" : loading ? "Loading map…" : <button type="button" onClick={retry}>Map unavailable · retry</button>}
        </div>}
        <div className={styles.scale}><span>{bar.label}</span><i style={{ width: bar.pixels }} /></div>
        <div className={styles.controls} role="group" aria-label="Map controls">
          <button type="button" aria-label="Zoom out" onClick={() => changeZoom(.5)} disabled={view.scale <= world.scale}><FiMinus aria-hidden /></button>
          <button type="button" aria-label="Zoom in" onClick={() => changeZoom(2)} disabled={view.scale >= maxScale}><FiPlus aria-hidden /></button>
          <button type="button" aria-label="Reset map view" onClick={() => setPosition(null)}><FiRotateCcw aria-hidden /></button>
        </div>
      </div>
      {!!pins.length && <div className={styles.shortcuts}>
        <div role="group" aria-label="Map extent">
          {close && <>
            <button type="button" onClick={() => setPosition(centeredView(close, size, 32))}>city</button>
            <button type="button" onClick={() => setPosition(centeredView(close, size, 540))}>region</button>
          </>}
          {!focus && <button type="button" onClick={() => setPosition(null)}>fit all</button>}
          <button type="button" onClick={() => setPosition({ ...world, x: initial.x })}>world</button>
        </div>
        {focus && !selectPlace && <code title="Coordinates supplied by the IP location provider">{focus.coordinates.latitude}°, {focus.coordinates.longitude}°</code>}
      </div>}
      {!!pins.length && (streets || close || view.scale >= 32768) && (
        <div className={styles.streetChoice}>
          <button type="button" aria-pressed={streets} onClick={() => {
            if (!streets && view.scale < 32768 && close) setPosition(centeredView(close, size, 32));
            toggleStreets();
          }}>{streets ? "use local map" : "load street detail"}</button>
          <span>{street.failed ? "Street tiles unavailable. Showing the local map."
            : streets && view.scale < 32768 ? "Street detail resumes at closer zoom."
            : "OpenStreetMap receives the visible area and your connection IP. The visitor’s IP stays private."}</span>
        </div>
      )}
      {!pins.length && overview && !loading && !failed && !boundary && <small>No country outline available.</small>}
    </>
  );
}
