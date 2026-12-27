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

const intersects = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const square = ({ x, y }: Point, r: number): Box => ({ left: x - r, right: x + r, top: y - r, bottom: y + r });
const plain = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Estimate label widths without reading the DOM on every pan frame.
function labelWidth(name: string, major: boolean) {
  let em = 0;
  for (const c of name) em += /[iljtI .,'’]/.test(c) ? .32 : /[MWmw\u2e80-\uffff]/.test(c) ? .96 : /[A-Z]/.test(c) ? .75 : .59;
  return Math.ceil(em * (major ? 13.5 : 12)) + 6;
}

export function cityLabels(tiles: Tile[], size: Size, markers: Obstacle[], overview: boolean, preferred: string[], gutter: number) {
  const priority = new Set(preferred.map(plain));
  const candidates = [];
  for (const tile of tiles) {
    const scale = tile.side / (overview ? 16384 : EXTENT);
    for (const [name, px, py, rank] of tile.data.cities ?? []) {
      const x = tile.x + px * scale, y = tile.y + py * scale;
      if (x < gutter + 4 || x > size.width - gutter - 4 || y < 6 || y > size.height - 6) continue;
      const preferredHere = priority.has(plain(name)) && markers.some((marker) => Math.hypot(marker.x - x, marker.y - y) < 48);
      candidates.push({ name, x, y, rank, score: rank + (preferredHere ? 100 : 0) });
    }
  }
  const placed: Label[] = [];
  const occupied: Box[] = [
    { left: 0, top: size.height - 44, right: 112, bottom: size.height },
    { left: size.width - 126, top: size.height - 52, right: size.width, bottom: size.height },
    ...markers.map((marker) => square(marker, marker.radius)),
  ];
  const limit = Math.ceil((size.width - 2 * gutter) * size.height / 5700);
  for (const point of candidates.sort((a, b) => b.score - a.score)) {
    const { x, y, name, rank } = point;
    const width = labelWidth(name, rank >= 55);
    const dot = square(point, 5);
    if (occupied.some((box, index) => index >= markers.length + 2 && intersects(box, dot))) continue;
    const near = markers.find((marker) => intersects(dot, square(marker, marker.radius)));
    const gap = near ? near.radius + 6 : 7;
    const cx = near ? near.x - x : 0, cy = near ? near.y - y : 0;
    const choices: [number, number, Label["anchor"]][] = [
      [cx + gap, 0, "start"], [cx - gap, 0, "end"], [0, cy - gap - 6, "middle"], [0, cy + gap + 6, "middle"],
    ];
    for (const [dx, dy, anchor] of choices) {
      const left = x + dx - (anchor === "middle" ? width / 2 : anchor === "end" ? width : 0);
      const area = { left: left - 2, right: left + width + 2, top: y + dy - 10, bottom: y + dy + 10 };
      if (area.left < 3 || area.right > size.width - 3 || area.top < 2 || area.bottom > size.height - 2) continue;
      if (occupied.some((box) => intersects(box, area))) continue;
      placed.push({ name, rank, x, y, dx, dy, anchor });
      occupied.push(area, dot);
      break;
    }
    if (placed.length >= limit) break;
  }
  return placed;
}
