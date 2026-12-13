import { useEffect, useState } from "react";
import { EXTENT, type Point, type Size, type visibleTiles } from "./mapGeometry.ts";

type City = [name: string, x: number, y: number, rank: number];
type Country = [iso: string, outline: string, x: number, y: number];
export type TileData = {
  land?: string; lakes?: string; rivers?: string; roads?: string;
  highways?: string; states?: string; borders?: string; cities?: City[]; countries?: Country[];
};
export type Tile = ReturnType<typeof visibleTiles>[number] & { data: TileData };
type Region = Record<number, TileData>;

const cache = new Map<string, Promise<Region>>();

async function load(name: string): Promise<Region> {
  const response = await fetch(`/visit-map/v1/${name}.gz`, { referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("Map unavailable");
  const data = await response.arrayBuffer();
  // Some CDNs send Content-Encoding, in which case fetch has already inflated the body.
  const raw = new Uint8Array(data);
  const decoded = raw[0] === 31 && raw[1] === 139
    ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).json()
    : JSON.parse(new TextDecoder().decode(raw));
  return name === "world" ? { 0: decoded } : decoded;
}

function region(name: string) {
  const existing = cache.get(name);
  if (existing) return existing;
  if (cache.size >= 6) cache.delete(cache.keys().next().value!);
  const request = load(name).catch((error) => {
    cache.delete(name);
    throw error;
  });
  cache.set(name, request);
  return request;
}

export function useAtlas(visible: ReturnType<typeof visibleTiles>, overview: boolean) {
  const names = overview ? "world" : [...new Set(visible.map((tile) => tile.region))].sort().join(",");
  const [state, setState] = useState<{ names: string; layers: Region; failed: boolean }>({ names: "", layers: {}, failed: false });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    void Promise.all(names.split(",").map(region)).then((regions) => {
      if (current) setState({ names, layers: Object.assign({}, ...regions), failed: false });
    }).catch(() => {
      if (current) setState({ names, layers: {}, failed: true });
    });
    return () => { current = false; };
  }, [names, attempt]);
  const tiles = visible.map((tile) => ({ ...tile, data: state.layers[tile.id] ?? {} }));
  return { tiles, loading: names !== state.names, failed: names === state.names && state.failed, retry: () => retry(attempt + 1) };
}

type Label = Point & { name: string; rank: number; width: number; offset: number };

// Place larger cities first and reserve enough space for each label, the estimate and the scale.
export function cityLabels(tiles: Tile[], size: Size, marker: Point | null, overview: boolean) {
  const candidates: Label[] = [];
  for (const tile of tiles) {
    const scale = tile.side / (overview ? 16384 : EXTENT);
    for (const [name, px, py, rank] of tile.data.cities ?? []) {
      const x = tile.x + px * scale, y = tile.y + py * scale;
      if (x < 8 || x > size.width - 8 || y < 10 || y > size.height - 14) continue;
      const width = Math.ceil(name.length * (rank >= 55 ? 7.4 : 6.6) + 11);
      candidates.push({ name, x, y, rank, width, offset: 6 });
    }
  }
  const placed: Label[] = [];
  const occupied = [{ x: 0, y: size.height - 18, width: 110 }, { x: size.width - 128, y: size.height - 24, width: 128 }];
  if (marker) occupied.push({ x: marker.x - 12, y: marker.y, width: 24 });
  for (const point of candidates.sort((a, b) => b.rank - a.rank)) {
    const { x, y, width } = point;
    const nearMarker = marker && Math.abs(marker.x - x) < 14 && Math.abs(marker.y - y) < 14;
    for (const offset of nearMarker ? [18, -width - 14] : [6, -width - 3]) {
      const left = x + offset;
      if (left < 3 || left + width > size.width - 2) continue;
      const min = nearMarker ? left : Math.min(left, x - 4);
      const max = nearMarker ? left + width : Math.max(left + width, x + 4);
      if (occupied.some((o) => Math.abs(o.y - y) < 21 && min < o.x + o.width && max > o.x)) continue;
      placed.push({ ...point, offset });
      occupied.push({ x: min, y, width: max - min });
      break;
    }
    if (placed.length >= Math.ceil(size.width * size.height / 6300)) break;
  }
  return placed;
}
