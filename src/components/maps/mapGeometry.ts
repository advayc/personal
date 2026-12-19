export type Coordinates = { latitude: number; longitude: number };
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type View = Point & { scale: number };
export const GRID = 32;
export const EXTENT = 8192;
export const MAX_SCALE = 256 * 2 ** 12;
export const COUNTRY_SCALE = 6300;
const DEG = Math.PI / 180;
const EARTH_KM = 6371.0088;
const equator = 2 * Math.PI * EARTH_KM;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const wrap = (n: number, limit: number) => ((n % limit) + limit) % limit;

// Normalized Web Mercator coordinates. Longitudes wrap, latitudes stop at the edge of the projection.
export function project({ longitude, latitude }: Coordinates): Point {
  const lat = clamp(latitude, -85.05112878, 85.05112878) * DEG;
  return { x: (longitude + 180) / 360, y: clamp((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2, 0, 1) };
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
  const scale = clamp(view.scale, Math.min(size.width, size.height), MAX_SCALE);
  const half = Math.min(.5, size.height / (2 * scale));
  return { x: wrap(view.x, 1), y: clamp(view.y, half, 1 - half), scale };
}

// Exclude the largest gap around the globe. A pair on either side of the
// date line then fits in a Pacific view instead of spanning the whole world.
export function fitPoints(points: Point[], size: Size, spanKm = 60): View {
  if (!points.length) return limitView({ x: .5, y: .5, scale: 0 }, size);
  const xs = points.map(({ x }) => wrap(x, 1)).sort((a, b) => a - b);
  let start = xs[0], gap = 1 - (xs[xs.length - 1] - start);
  for (let i = 1; i < xs.length; i++) {
    const distance = xs[i] - xs[i - 1];
    if (distance > gap) {
      gap = distance;
      start = xs[i];
    }
  }
  const ys = points.map(({ y }) => y);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const middle = { x: start + (1 - gap) / 2, y: (top + bottom) / 2 };
  const width = Math.max(1, size.width - 72), height = Math.max(1, size.height - 128);
  const scale = Math.min(centeredView(middle, size, spanKm).scale, width / (1 - gap), height / (bottom - top));
  return limitView({ ...middle, scale }, size);
}

export type MapPoint = { point: Point; label: string; count: number };

// Keep each cluster on a real estimate. Zooming splits nearby estimates,
// while coincident estimates remain accessible from the location list.
export function clusterPoints(points: MapPoint[], view: View, size: Size, separation: number) {
  const groups: (Point & { count: number; indices: number[] })[] = [];
  points.forEach(({ point, count }, index) => {
    const { x, y } = screenPoint(point, view, size);
    // Test visibility on the pixel grid. At the Mercator limit the projection
    // can round a boundary point a fraction of a pixel outside the viewport.
    if (x < -.5 || x > size.width + .5 || y < -.5 || y > size.height + .5) return;
    const match = groups.find((p) => Math.abs(p.x - x) < separation && Math.abs(p.y - y) < separation);
    if (match) {
      match.indices.push(index);
      match.count += count;
    } else groups.push({ x, y, count, indices: [index] });
  });
  return groups;
}

export function centeredView(origin: Point, size: Size, spanKm: number) {
  const scale = Math.min(size.width, size.height) * equator * Math.cos(latitudeAt(origin.y)) / spanKm;
  return limitView({ ...origin, scale }, size);
}

export function zoom(view: View, size: Size, factor: number, anchor = { x: 0, y: 0 }, maxScale = MAX_SCALE) {
  const next = limitView({ ...view, scale: Math.min(maxScale, view.scale * factor) }, size);
  const delta = 1 / view.scale - 1 / next.scale;
  return limitView({ scale: next.scale, x: view.x + anchor.x * delta, y: view.y + anchor.y * delta }, size);
}

export function screenPoint(point: Point, view: View, size: Size) {
  const dx = point.x - view.x;
  return { x: size.width / 2 + (dx - Math.round(dx)) * view.scale, y: size.height / 2 + (point.y - view.y) * view.scale };
}

export function visibleTiles(view: View, size: Size, grid: number) {
  const left = (view.x - size.width / (2 * view.scale)) * grid;
  const half = Math.min(.5, size.width / (2 * view.scale));
  const top = (view.y - size.height / (2 * view.scale)) * grid;
  const side = view.scale / grid;
  const result = [];
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(grid, top + size.height / side); y++) {
    for (let x = Math.floor((view.x - half) * grid); x < (view.x + half) * grid; x++) {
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

// Add the spherical bounds of the provider's radius to the initial fit.
// Without these, a comparison can crop a large circle at the map edge.
export function estimateBounds(coordinates: Coordinates, km?: number | null) {
  const center = project(coordinates);
  if (!km) return [center];
  const { latitude, longitude } = coordinates;
  const arc = km / EARTH_KM;
  const polar = Math.abs(latitude) * DEG + arc >= Math.PI / 2;
  const offset = polar ? 180 : Math.asin(Math.sin(arc) / Math.cos(latitude * DEG)) / DEG;
  const points = [center,
    project({ latitude: latitude + arc / DEG, longitude }),
    project({ latitude: latitude - arc / DEG, longitude }),
    project({ latitude, longitude: longitude + offset }),
    project({ latitude, longitude: longitude - offset }),
  ];
  if (polar) points.push({ ...center, x: center.x + .25 }, { ...center, x: center.x - .25 });
  return points;
}

// The bundled world layer stores outlines as absolute SVG M/L coordinates.
// Frame the outline without inventing a city or dropping a pin on a capital.
export function countryView(outline: string, size: Size) {
  const points = Array.from(outline.matchAll(/[ML](-?\d+) (-?\d+)/g), ([, x, y]) =>
    ({ x: Number(x) / 16384, y: Number(y) / 16384 }));
  const view = fitPoints(points, size);
  return { ...view, scale: Math.min(COUNTRY_SCALE, view.scale) };
}

export function streetTiles(view: View, size: Size) {
  const level = Math.round(Math.log2(view.scale / 256));
  const grid = 2 ** level;
  return visibleTiles(view, size, grid).map(({ id, x, y, side }) => ({
    src: `https://tile.openstreetmap.org/${level}/${id % grid}/${Math.floor(id / grid)}.png`,
    x, y, side,
  }));
}
