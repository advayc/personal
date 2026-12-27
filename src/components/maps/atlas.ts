import { useEffect, useState } from "react";
import { EXTENT, type Point, type Size, type visibleTiles } from "./mapGeometry.ts";
import { tileCoverage } from "./tileCoverage.ts";

type City = [name: string, x: number, y: number, rank: number];
type Country = [iso: string, outline: string, x: number, y: number];
export type TileData = {
  land?: string; lakes?: string; rivers?: string; roads?: string;
  highways?: string; states?: string; borders?: string; cities?: City[]; countries?: Country[];
};
export type Tile = ReturnType<typeof visibleTiles>[number] & { data: TileData };
type Atlas = { names: string; layers: Record<string, TileData>; failed: boolean };

// Keep in-flight tiles separate so panning can't evict a shared download.
const cache = new Map<string, TileData>();
const pending = new Map<string, Promise<TileData | undefined>>();
const CACHE_LIMIT = 64;
// Two of the largest tiles fit the 12 s timeout at 400 kbps.
const DOWNLOAD_LIMIT = 2;
const downloadDeadline = () => globalThis.AbortSignal?.timeout?.(12_000);

async function load(name: string, signal?: AbortSignal): Promise<TileData> {
  const path = name === "world" ? name : `tiles/${name}`;
  const response = await fetch(`/visit-map/v1/${path}.gz`, { referrerPolicy: "no-referrer", signal });
  if (!response.ok) throw new Error("Map unavailable");
  const data = await response.arrayBuffer();
  // Some CDNs send Content-Encoding, in which case fetch has already inflated the body.
  const raw = new Uint8Array(data);
  return raw[0] === 31 && raw[1] === 139
    ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).json()
    : JSON.parse(new TextDecoder().decode(raw));
}

function requestTile(name: string, deadline?: AbortSignal) {
  const existing = cache.get(name);
  if (existing) {
    cache.delete(name);
    cache.set(name, existing);
    return Promise.resolve(existing);
  }
  const shared = pending.get(name);
  if (shared) return shared;
  // Zooming out should never wait behind a batch of detail tiles.
  if (name !== "world" && pending.size >= DOWNLOAD_LIMIT) return;
  const request = load(name, deadline).then((data) => {
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(name, data);
    return data;
  }, () => undefined).finally(() => pending.delete(name));
  pending.set(name, request);
  return request;
}

export function atlasKey(visible: ReturnType<typeof visibleTiles>, overview: boolean) {
  if (overview) return "world";
  const ids = visible.map(({ id }) => id).filter((id) => tileCoverage[id] === "#");
  return [...new Set(ids)].sort((a, b) => a - b).join(",");
}

export async function loadAtlas(names: string, signal?: AbortSignal, onProgress?: (layers: Atlas["layers"]) => void): Promise<Atlas> {
  const remaining = new Set(names ? names.split(",") : []);
  const layers: Atlas["layers"] = {};
  const parts = [];
  let failed = false;
  // Waiting for a slot counts toward the same timeout as downloading. Only a
  // successful download gives queued tiles another window to make progress.
  let deadline = downloadDeadline();
  // Each view owns its queue. On pan, keep shared downloads but drop obsolete work.
  while (remaining.size && !signal?.aborted && !deadline?.aborted) {
    for (const name of remaining) {
      const request = requestTile(name, deadline);
      if (!request) continue;
      remaining.delete(name);
      const downloading = pending.has(name);
      parts.push(request.then((data) => {
        if (!data) failed = true;
        else {
          layers[name] = data;
          if (downloading && remaining.size && !signal?.aborted) deadline = downloadDeadline();
          if (!signal?.aborted) onProgress?.(layers);
        }
      }));
    }
    if (remaining.size) await Promise.race(pending.values());
  }
  await Promise.all(parts);
  return { names, layers, failed: failed || remaining.size > 0 };
}

export function useAtlas(visible: ReturnType<typeof visibleTiles>, overview: boolean) {
  const names = atlasKey(visible, overview);
  const [state, setState] = useState<Atlas>({ names: "", layers: {}, failed: false });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let frame = 0;
    void loadAtlas(names, controller.signal, (layers) => {
      // Paint ready tiles without waiting for a slow neighbour, at most once per frame.
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        setState({ names: "", layers: { ...layers }, failed: false });
      });
    }).then((atlas) => {
      if (controller.signal.aborted) return;
      cancelAnimationFrame(frame);
      setState(atlas);
    });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
    };
  }, [names, attempt]);
  // World outlines use a different coordinate extent from detail tile zero.
  const tiles = visible.map((tile) => ({ ...tile, data: state.layers[overview ? "world" : tile.id] ?? {} }));
  return {
    tiles, loading: names !== state.names, failed: names === state.names && state.failed,
    retry: () => {
      setState({ ...state, names: "", failed: false });
      retry(attempt + 1);
    },
  };
}

type Box = { left: number; right: number; top: number; bottom: number };
type Label = Point & { name: string; rank: number; dx: number; dy: number; anchor: "start" | "middle" | "end" };
type Obstacle = Point & { radius: number };

const square = ({ x, y }: Point, r: number): Box => ({ left: x - r, right: x + r, top: y - r, bottom: y + r });
const plain = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function firstOverlap<T extends Box>(boxes: T[], area: Box) {
  for (const box of boxes) {
    if (box.left < area.right && box.right > area.left && box.top < area.bottom && box.bottom > area.top) return box;
  }
}

// Estimate label widths without reading the DOM on every pan frame.
function labelWidth(name: string, major: boolean) {
  let em = 0;
  for (const c of name) em += /[iljtI .,'’]/.test(c) ? .32 : /[MWmw\u2e80-\uffff]/.test(c) ? .96 : /[A-Z]/.test(c) ? .75 : .59;
  return Math.ceil(em * (major ? 13.5 : 12)) + 6;
}

type CityInfo = { matches: (boolean | undefined)[]; widths: number[] };

// Scoped to one map's current pins. The atlas replaces city arrays on reload,
// so evicting a tile also releases its lookup tables.
export function cityPriorities(names: string[]) {
  return { preferred: new Set(names.map(plain)), info: new WeakMap<City[], CityInfo>() };
}

const DOT_RADIUS = 5;
const PREFERRED_DISTANCE = 48;
type Cell = { markers: (Box & { marker: Obstacle })[]; labels: Box[]; occupied: Box[] };

// Only the broad collision search uses cells. All decisions still use the
// original screen coordinates, strict intersections and marker order.
function labelGrid(size: Size, markers: Obstacle[]) {
  const side = 48;
  const columns = Math.ceil(size.width / side), rows = Math.ceil(size.height / side);
  const cells = new Array<Cell>(columns * rows);
  function cell(x: number, y: number) {
    return cells[y * columns + x] ??= { markers: [], labels: [], occupied: [] };
  }
  function at(x: number, y: number) {
    return cell(Math.floor(x / side), Math.floor(y / side));
  }

  function cover(box: Box, pad: number, add: (cell: Cell) => void) {
    const left = Math.max(0, Math.floor((box.left - pad) / side));
    const right = Math.min(columns - 1, Math.floor((box.right + pad) / side));
    const top = Math.max(0, Math.floor((box.top - pad) / side));
    const bottom = Math.min(rows - 1, Math.floor((box.bottom + pad) / side));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) add(cell(x, y));
    }
  }

  function reserve(box: Box) {
    cover(box, 0, (cell) => cell.occupied.push(box));
  }
  reserve({ left: 0, top: size.height - 44, right: 112, bottom: size.height });
  reserve({ left: size.width - 126, top: size.height - 52, right: size.width, bottom: size.height });
  for (const marker of markers) {
    const box = { ...square(marker, marker.radius), marker };
    reserve(box);
    const reach = Math.max(PREFERRED_DISTANCE, marker.radius + DOT_RADIUS);
    cover(square(marker, reach), 0, (cell) => cell.markers.push(box));
  }

  // Dots only collide with previously placed labels and dots. Include their
  // radius so testing the cell at the new dot's center is sufficient.
  function place(box: Box) {
    cover(box, DOT_RADIUS, (cell) => {
      cell.labels.push(box);
      cell.occupied.push(box);
    });
  }
  function blocked(area: Box) {
    const left = Math.floor(area.left / side), right = Math.floor(area.right / side);
    const bottom = Math.floor(area.bottom / side);
    for (let y = Math.floor(area.top / side); y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        if (firstOverlap(cell(x, y).occupied, area)) return true;
      }
    }
    return false;
  }
  return { at, place, blocked };
}

type CityRun = {
  tile: Tile; scale: number; cities: City[]; widths: number[];
  score: number; start: number; end: number;
};

function visibleCity(x: number, y: number, size: Size, gutter: number) {
  return x >= gutter + 4 && x <= size.width - gutter - 4 && y >= 6 && y <= size.height - 6;
}

function nearMarker(markers: Cell["markers"], x: number, y: number) {
  for (const { marker } of markers) {
    if (Math.hypot(marker.x - x, marker.y - y) < PREFERRED_DISTANCE) return true;
  }
  return false;
}

// Bundled cities are grouped by population, so a single sort entry can cover
// many consecutive cities. Split runs at score changes and keep the sort stable
// to preserve ties across tiles, wraps and duplicate names.
function rankedCities(tiles: Tile[], size: Size, overview: boolean, gutter: number,
  grid: ReturnType<typeof labelGrid>, { preferred, info }: ReturnType<typeof cityPriorities>) {
  const runs: CityRun[] = [];
  for (const tile of tiles) {
    const cities = tile.data.cities;
    if (!cities?.length) continue;
    const scale = tile.side / (overview ? 16384 : EXTENT);
    let entry = info.get(cities);
    if (!entry) {
      entry = { matches: new Array(cities.length), widths: new Array(cities.length) };
      info.set(cities, entry);
    }
    const { matches, widths } = entry;
    let run: CityRun | undefined;
    for (let i = 0; i < cities.length; i++) {
      const city = cities[i];
      let score = city[3];
      // Reuse name matches and check marker proximity in the current view.
      if (preferred.size && matches[i] !== false) {
        const x = tile.x + city[1] * scale, y = tile.y + city[2] * scale;
        if (visibleCity(x, y, size, gutter)) {
          const nearby = grid.at(x, y).markers;
          if (nearby.length) {
            matches[i] ??= preferred.has(plain(city[0]));
            if (matches[i] && nearMarker(nearby, x, y)) score += 100;
          }
        }
      }
      if (run?.score === score) continue;
      if (run) run.end = i;
      run = { tile, scale, cities, widths, score, start: i, end: cities.length };
      runs.push(run);
    }
  }
  return runs.sort((a, b) => b.score - a.score);
}

export function cityLabels(tiles: Tile[], size: Size, markers: Obstacle[], overview: boolean,
  preferred: string[] | ReturnType<typeof cityPriorities>, gutter: number) {
  const placed: Label[] = [];
  if (!tiles.some((tile) => tile.data.cities?.length)) return placed;
  const priorities = Array.isArray(preferred) ? cityPriorities(preferred) : preferred;
  const grid = labelGrid(size, markers);
  const limit = Math.ceil((size.width - 2 * gutter) * size.height / 5700);
  for (const { tile, scale, cities, widths, start, end } of rankedCities(tiles, size, overview, gutter, grid, priorities)) {
    for (let i = start; i < end; i++) {
      const [name, px, py, rank] = cities[i];
      const x = tile.x + px * scale, y = tile.y + py * scale;
      if (!visibleCity(x, y, size, gutter)) continue;
      const dot = square({ x, y }, DOT_RADIUS);
      const cell = grid.at(x, y);
      if (firstOverlap(cell.labels, dot)) continue;
      const width = widths[i] ??= labelWidth(name, rank >= 55);
      const near = firstOverlap(cell.markers, dot)?.marker;
      const gap = near ? near.radius + 6 : 7;
      const cx = near ? near.x - x : 0, cy = near ? near.y - y : 0;
      // Try right, left, above and below in order, stopping at the first fit.
      for (let side = 0; side < 4; side++) {
        const dx = side === 0 ? cx + gap : side === 1 ? cx - gap : 0;
        const dy = side === 2 ? cy - gap - 6 : side === 3 ? cy + gap + 6 : 0;
        const anchor = side === 0 ? "start" : side === 1 ? "end" : "middle";
        const left = x + dx - (anchor === "middle" ? width / 2 : anchor === "end" ? width : 0);
        const area = { left: left - 2, right: left + width + 2, top: y + dy - 10, bottom: y + dy + 10 };
        if (area.left < 3 || area.right > size.width - 3 || area.top < 2 || area.bottom > size.height - 2) continue;
        if (grid.blocked(area)) continue;
        placed.push({ name, rank, x, y, dx, dy, anchor });
        grid.place(area);
        grid.place(dot);
        break;
      }
      if (placed.length >= limit) return placed;
    }
  }
  return placed;
}
