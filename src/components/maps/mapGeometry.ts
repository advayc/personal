export type Coordinates = { latitude: number; longitude: number };
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type View = Point & { scale: number };
export const GRID = 32;
export const EXTENT = 8192;
export const MAX_SCALE = 256 * 2 ** 12;
const DEG = Math.PI / 180;
const EARTH_KM = 6371.0088;
const equator = 2 * Math.PI * EARTH_KM;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const wrap = (n: number, limit: number) => ((n % limit) + limit) % limit;

// Normalized Web Mercator coordinates. Longitudes wrap, latitudes stop at the edge of the projection.
export function project({ longitude, latitude }: Coordinates): Point {
  const lat = clamp(latitude, -85.05112878, 85.05112878) * DEG;
  return { x: (longitude + 180) / 360, y: (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 };
}

function latitudeAt(y: number) {
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * y)));
}

export function distanceKm(a: Coordinates, b: Coordinates) {
  const h = Math.sin((a.latitude - b.latitude) * DEG / 2) ** 2 + Math.cos(a.latitude * DEG) *
    Math.cos(b.latitude * DEG) * Math.sin((a.longitude - b.longitude) * DEG / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function limitView(view: View, size: Size): View {
  const scale = clamp(view.scale, Math.max(size.width, size.height), MAX_SCALE);
  const half = size.height / (2 * scale);
  return { x: wrap(view.x, 1), y: clamp(view.y, half, 1 - half), scale };
}

export function centeredView(origin: Point, size: Size, spanKm: number) {
  const scale = Math.min(size.width, size.height) * equator * Math.cos(latitudeAt(origin.y)) / spanKm;
  return limitView({ ...origin, scale }, size);
}

export function zoom(view: View, size: Size, factor: number, anchor = { x: 0, y: 0 }) {
  const next = limitView({ ...view, scale: view.scale * factor }, size);
  const delta = 1 / view.scale - 1 / next.scale;
  return limitView({ scale: next.scale, x: view.x + anchor.x * delta, y: view.y + anchor.y * delta }, size);
}

export function screenPoint(point: Point, view: View, size: Size) {
  const dx = point.x - view.x;
  return { x: size.width / 2 + (dx - Math.round(dx)) * view.scale, y: size.height / 2 + (point.y - view.y) * view.scale };
}

export function visibleTiles(view: View, size: Size, grid: number) {
  const left = (view.x - size.width / (2 * view.scale)) * grid;
  const top = (view.y - size.height / (2 * view.scale)) * grid;
  const side = view.scale / grid;
  const result = [];
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(grid, top + size.height / side); y++) {
    for (let x = Math.floor(left); x < left + size.width / side; x++) {
      const column = wrap(x, grid);
      result.push({
        x: (x - left) * side, y: (y - top) * side, side,
        key: x + ":" + y, id: y * grid + column,
        region: String(Math.floor(y / 8) * 4 + Math.floor(column / 8)),
      });
    }
  }
  return result;
}

export function scaleBar(view: View) {
  const kmPerPixel = equator * Math.cos(latitudeAt(view.y)) / view.scale;
  const target = kmPerPixel * 82;
  const unit = 10 ** Math.floor(Math.log10(target));
  const km = (target >= 5 * unit ? 5 : target >= 2 * unit ? 2 : 1) * unit;
  return { pixels: km / kmPerPixel, label: km < 1 ? Math.round(km * 1000) + " m" : km + " km" };
}

// A geodesic ring, projected point by point so it stays accurate away from the equator.
export function radiusPath(center: Coordinates, km: number, view: View, size: Size) {
  const arc = km / EARTH_KM;
  const lat = center.latitude * DEG;
  const origin = project(center);
  const marker = screenPoint(origin, view, size);
  let path = "";
  let previous = marker.x;
  for (let i = 0; i <= 96; i++) {
    const bearing = Math.PI * i / 48;
    const next = Math.asin(clamp(Math.sin(lat) * Math.cos(arc) + Math.cos(lat) * Math.sin(arc) * Math.cos(bearing), -1, 1));
    const offset = Math.atan2(Math.sin(bearing) * Math.sin(arc) * Math.cos(lat), Math.cos(arc) - Math.sin(lat) * Math.sin(next));
    const point = project({ longitude: center.longitude + offset / DEG, latitude: next / DEG });
    const rawX = marker.x + (point.x - origin.x) * view.scale;
    const x = rawX + view.scale * Math.round((previous - rawX) / view.scale);
    const y = marker.y + (point.y - origin.y) * view.scale;
    path += (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    previous = x;
  }
  return path;
}
