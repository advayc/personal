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

// Keep adjacent views warm and share in-flight requests across maps.
const cache = new Map<string, Promise<TileData>>();
const CACHE_LIMIT = 64;

async function load(name: string): Promise<TileData> {
  const path = name === "world" ? name : `tiles/${name}`;
  const response = await fetch(`/visit-map/v1/${path}.gz`, {
    referrerPolicy: "no-referrer", signal: globalThis.AbortSignal?.timeout?.(12_000),
  });
  if (!response.ok) throw new Error("Map unavailable");
  const data = await response.arrayBuffer();
  // Some CDNs send Content-Encoding, in which case fetch has already inflated the body.
  const raw = new Uint8Array(data);
  return raw[0] === 31 && raw[1] === 139
    ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).json()
    : JSON.parse(new TextDecoder().decode(raw));
}

function requestTile(name: string) {
  const existing = cache.get(name);
  const request = existing ?? load(name).catch((error) => {
    if (cache.get(name) === request) cache.delete(name);
    throw error;
  });
  if (existing) cache.delete(name);
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  cache.set(name, request);
  return request;
}

export function atlasKey(visible: ReturnType<typeof visibleTiles>, overview: boolean) {
  if (overview) return "world";
  const ids = visible.map(({ id }) => id).filter((id) => tileCoverage[id] === "#");
  return [...new Set(ids)].sort((a, b) => a - b).join(",");
}

export async function loadAtlas(names: string): Promise<Atlas> {
  const keys = names ? names.split(",") : [];
  const parts = await Promise.allSettled(keys.map(requestTile));
  const layers: Atlas["layers"] = {};
  parts.forEach((part, index) => {
    if (part.status === "fulfilled") layers[keys[index]] = part.value;
  });
  return { names, layers, failed: parts.some((part) => part.status === "rejected") };
}

export function useAtlas(visible: ReturnType<typeof visibleTiles>, overview: boolean) {
  const names = atlasKey(visible, overview);
  const [state, setState] = useState<Atlas>({ names: "", layers: {}, failed: false });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    void loadAtlas(names).then((atlas) => {
      if (current) setState(atlas);
    });
    return () => { current = false; };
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
