// Offline map refresh only. No downloads on normal site builds or when a visit is captured.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import geojsonvt from "geojson-vt";

const cache = process.argv[2] ?? ".visit-data/map-sources";
const output = "public/visit-map/v1";
const base = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson";
const extent = 8192;
const zoom = 5;
const grid = 2 ** zoom;
const regions = Array.from({ length: 16 }, () => ({}));

await Promise.all([cache, output].map((directory) => mkdir(directory, { recursive: true })));

async function source(name, url) {
  const file = join(cache, name);
  try { return await readFile(file); } catch { /* first download */ }
  const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`Could not load ${name} (${response.status})`);
  const data = Buffer.from(await response.arrayBuffer());
  await writeFile(file, data);
  return data;
}

async function earth(name) {
  const layer = name === "countries" ? "50m_admin_0_countries" : "10m_" + name;
  return JSON.parse((await source(name + ".json", `${base}/ne_${layer}.geojson`)).toString());
}

// Each regional download contains 8 × 8 tiles. The SVG only renders the visible tiles.
function tile(x, y) {
  const region = regions[Math.floor(y / 8) * 4 + Math.floor(x / 8)];
  return region[y * grid + x] ??= {};
}
function paths(feature) {
  return feature.geometry.map((line) => "M" + line.map(([x, y]) => x + " " + y).join("L") + (feature.type === 3 ? "Z" : "")).join("");
}

async function layer(name, key) {
  const data = await earth(name);
  data.features = data.features.filter(({ properties: p }) =>
    (key !== "land" || p.featurecla === "Land") &&
    (key !== "rivers" || p.featurecla === "River") &&
    (key !== "roads" || !/Ferry|Track/.test(p.type)));
  for (const feature of data.features) {
    feature.properties = { key: key === "roads" && feature.properties.type === "Major Highway" ? "highways" : key };
  }
  const index = geojsonvt(data, { maxZoom: zoom + 1, indexMaxZoom: zoom, extent, buffer: 8, tolerance: 2 });
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      for (const feature of index.getTile(zoom, x, y)?.features ?? []) {
        const target = tile(x, y);
        target[feature.tags.key] = (target[feature.tags.key] ?? "") + paths(feature);
      }
    }
  }
}

function point(lon, lat) {
  const y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
  return [(lon + 180) / 360, y];
}

async function cities() {
  await source("cities1000.zip", "https://download.geonames.org/export/dump/cities1000.zip");
  const text = execFileSync("unzip", ["-p", join(cache, "cities1000.zip"), "cities1000.txt"], { maxBuffer: 128_000_000, encoding: "utf8" });
  const records = text.trim().split("\n").map((line) => {
    const [, original, ascii, , latitude, longitude, , kind, , , , , , , population] = line.split("\t");
    const [x, y] = point(+longitude, +latitude);
    const name = /\p{Script=Latin}/u.test(original) ? original : ascii;
    return { x, y, name, rank: kind === "PPLC" ? Math.max(500_000, +population) : +population };
  }).sort((a, b) => b.rank - a.rank);
  if (records.length < 100_000) throw new Error("Incomplete GeoNames extract");
  for (const { x, y, name, rank } of records) {
    if (!name || x < 0 || x >= 1 || y < 0 || y >= 1) continue;
    const tx = Math.floor(x * grid), ty = Math.floor(y * grid);
    const rows = tile(tx, ty).cities ??= [];
    rows.push([name, Math.round((x * grid - tx) * extent), Math.round((y * grid - ty) * extent), Math.round(Math.log10(rank + 1) * 10)]);
  }
  return records.length;
}

async function world() {
  const outline = await earth("countries");
  const index = geojsonvt(outline, { extent: 16384, tolerance: 2, buffer: 0 });
  const countries = index.getTile(0, 0, 0).features.map((feature) => {
    const { ISO_A2_EH, LABEL_X, LABEL_Y } = feature.tags;
    const [x, y] = point(LABEL_X, LABEL_Y);
    return [ISO_A2_EH, paths(feature), +x.toFixed(5), +y.toFixed(5)];
  });
  const { features } = await earth("populated_places_simple");
  const labels = features.filter((f) => f.properties.scalerank <= 5).sort((a, b) => b.properties.pop_max - a.properties.pop_max).map((f) => {
    const [x, y] = point(...f.geometry.coordinates);
    return [f.properties.name, Math.round(x * 16384), Math.round(y * 16384), 60];
  });
  return { countries, cities: labels };
}

const layers = {
  land: "land", lakes: "lakes", rivers_lake_centerlines: "rivers", roads: "roads",
  admin_1_states_provinces_lines: "states", admin_0_boundary_lines_land: "borders",
};
for (const [name, key] of Object.entries(layers)) await layer(name, key);
const count = await cities();
const overview = await world();
for (const [name, data] of [...regions.entries(), ["world", overview]]) {
  const bytes = gzipSync(JSON.stringify(data), { level: 9 });
  await writeFile(join(output, name + ".gz"), bytes);
}
console.log(`Prepared ${count.toLocaleString()} places, ${overview.countries.length} country outlines and ${regions.length} regional maps.`);
