import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import test from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import { coverageSource, writeDetailTiles } from "./visit-map-tiles.mjs";
import { atlasKey, cityLabels, cityPriorities, loadAtlas } from "../src/components/maps/atlas.ts";
import {
  COUNTRY_SCALE, EXTENT, GRID, MAX_SCALE, centeredView, clusterPoints, countryView, distanceKm, estimateBounds,
  fitPoints, limitView, project, radiusPath, screenPoint, streetTiles, visibleTiles, zoom,
} from "../src/components/maps/mapGeometry.ts";
import { captureEstimate, locationCoordinates } from "../src/lib/visits/locationEvidence.ts";
import { captureLocation } from "../src/lib/visits/captureLocation.ts";

const size = { width: 540, height: 340 };
const point = (latitude, longitude) => project({ latitude, longitude });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} differs from ${b}`);

test("a refresh preserves SVG paths and city data and removes obsolete tiles", async (t) => {
  const output = mkdtempSync(join(tmpdir(), "visit-map-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const index = join(output, "tileCoverage.ts");
  const tile = { land: "M-8 0L8192 12L10 20Z", cities: [["Montréal", 3759, 3661, 62]] };
  await writeDetailTiles(output, { 360: { roads: "M1 2L3 4" }, 361: tile }, index);
  await writeDetailTiles(output, { 361: tile }, index);
  assert.deepEqual(readdirSync(join(output, "tiles")), ["361.gz"]);
  assert.deepEqual(JSON.parse(gunzipSync(readFileSync(join(output, "tiles/361.gz")))), tile);
  assert.equal(readFileSync(index, "utf8"), coverageSource({ 361: tile }));
});

test("the coverage index regenerates exactly from the bundled detail tiles", () => {
  const directory = new URL("../public/visit-map/v1/tiles/", import.meta.url);
  const expected = readFileSync(new URL("../src/components/maps/tileCoverage.ts", import.meta.url), "utf8");
  const tiles = {};
  for (const file of existsSync(directory) ? readdirSync(directory) : []) {
    const id = Number.parseInt(file, 10);
    assert.ok(file === `${id}.gz` && id >= 0 && id < GRID * GRID);
    const data = JSON.parse(gunzipSync(readFileSync(new URL(file, directory))));
    assert.ok(Object.keys(data).length, file);
    tiles[id] = true;
  }
  if (coverageSource(tiles) !== expected) {
    // Only Git's skip-worktree entries may be absent in a sparse checkout.
    const tracked = execFileSync("git", ["ls-files", "-t", "--", "public/visit-map/v1/tiles"], {
      cwd: new URL("../", import.meta.url), encoding: "utf8",
    });
    for (const [, id] of tracked.matchAll(/^S public\/visit-map\/v1\/tiles\/(\d+)\.gz$/gm)) tiles[id] = true;
  }
  assert.equal(coverageSource(tiles), expected);
});

test("detail requests skip empty ocean cells and use the same keys across pans and wraps", async (t) => {
  const viewport = { width: 1000, height: 350 };
  const view = (lat, lon, span) => visibleTiles(centeredView(point(lat, lon), viewport, span), viewport, GRID);
  const london = view(51.5072, -.12, 32);
  assert.equal(atlasKey(london, false), "335,336");
  assert.equal(atlasKey([...london, ...london].reverse(), false), "335,336");
  // The wider viewport also includes empty tile 334.
  assert.equal(atlasKey(view(51.5072, -.12, 540), false), "335,336");
  const ocean = view(48, 179.99, 32);
  assert.deepEqual(ocean.map(({ id }) => id), [383, 352]);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ countries: [] }));
  assert.deepEqual(await loadAtlas(atlasKey(ocean, false)), { names: "", layers: {}, failed: false });
  assert.equal(fetch.mock.callCount(), 0);
  const overview = await loadAtlas(atlasKey(ocean, true));
  assert.deepEqual(overview.layers, { world: { countries: [] } });
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [url] }) => url), ["/visit-map/v1/world.gz"]);
});

test("maps share pending tiles, retain partial detail and only retry the failed download", async (t) => {
  const requests = [];
  const west = { land: "M10 20L30 40Z", cities: [["London", 8100, 5248, 70]] };
  const east = { rivers: "M0 10L20 40" };
  let disconnected = true;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push([url, options.referrerPolicy]);
    if (url.endsWith("/335.gz")) return new Response(gzipSync(JSON.stringify(west)));
    if (disconnected) throw new TypeError("Connection lost");
    return Response.json(east); // A CDN may have already decompressed the body.
  });
  const [first, second] = await Promise.all([loadAtlas("335,336"), loadAtlas("335,336")]);
  assert.deepEqual(first, { names: "335,336", layers: { 335: west }, failed: true });
  assert.deepEqual(second, first);
  disconnected = false;
  assert.deepEqual(await loadAtlas("335,336"), { names: "335,336", layers: { 335: west, 336: east }, failed: false });
  assert.deepEqual(requests, [335, 336, 336].map((id) => [`/visit-map/v1/tiles/${id}.gz`, "no-referrer"]));
});

test("a fast pan drops queued work and a stalled tile does not hide the rest of a wide view", async (t) => {
  const viewport = { width: 1150, height: 800 };
  const origin = point(43.6532, -79.3832);
  const view = (dx) => atlasKey(visibleTiles({ ...origin, x: origin.x + dx / 6400, scale: 6400 }, viewport, GRID), false);
  const ids = view(0).split(",");
  assert.ok(ids.length > 20);
  const stall = Promise.withResolvers();
  const requests = [];
  let active = 0, peak = 0;
  t.mock.method(globalThis, "fetch", (url) => {
    const id = basename(url, ".gz");
    requests.push(id);
    peak = Math.max(peak, ++active);
    const response = requests.length === 1 ? stall.promise : Promise.resolve(Response.json({ land: id }));
    return response.finally(() => { active--; });
  });

  const abandoned = [];
  let staleUpdates = 0;
  for (let dx = 0; dx <= 2400; dx += 100) {
    const controller = new AbortController();
    abandoned.push(loadAtlas(view(dx), controller.signal, () => staleUpdates++));
    controller.abort();
  }
  let ready = [];
  const current = loadAtlas(view(0), undefined, (layers) => { ready = Object.keys(layers); });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(peak, 2);
  assert.deepEqual(ready, ids.slice(1));
  assert.deepEqual(requests, ids);
  stall.resolve(new Response(null, { status: 404 }));
  const result = await current;
  await Promise.all(abandoned);
  assert.equal(staleUpdates, 0);
  assert.equal(result.failed, true);
  assert.deepEqual(Object.keys(result.layers), ready);
  const retry = await loadAtlas(view(0));
  assert.equal(retry.failed, false);
  assert.deepEqual(Object.keys(retry.layers), ids);
  assert.deepEqual(requests, [...ids, ids[0]]);
});

test("an outage costs one timeout including a wait for old downloads, then a slow retry can finish", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const advance = (ms) => {
    t.mock.timers.tick(ms);
    return new Promise((resolve) => setImmediate(resolve));
  };
  t.mock.method(AbortSignal, "timeout", (ms) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  let offline = true;
  const fetch = t.mock.method(globalThis, "fetch", (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    if (!offline) setTimeout(() => resolve(Response.json({ land: url })), 8000);
  }));

  const names = Array.from({ length: 29 }, (_, i) => 960 + i).join(",");
  const stalled = loadAtlas(names);
  await advance(12_000);
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(await stalled, { names, layers: {}, failed: true });

  const pan = new AbortController();
  const previous = loadAtlas("990,991,992", pan.signal);
  await advance(4000);
  pan.abort();
  const current = loadAtlas(names);
  await advance(8000); // Old requests expire. Only four seconds remain for this view.
  await previous;
  await advance(4000);
  assert.deepEqual(await current, { names, layers: {}, failed: true });

  offline = false;
  const retry = loadAtlas(names);
  for (let batch = 0; batch < 15; batch++) await advance(8000);
  const result = await retry;
  assert.equal(result.failed, false);
  assert.equal(Object.keys(result.layers).join(","), names);
});

test("capture and historical estimates reject missing evidence and placeholder coordinates", () => {
  const capture = (city = "London", country = "GB", latitude = "51.5", longitude = "0") => {
    const fields = { city, country, latitude, longitude };
    return captureLocation((key) => fields[key.slice("x-vercel-ip-".length)], true);
  };
  assert.deepEqual(captureEstimate(capture()).coordinates, { latitude: 51.5, longitude: 0 });
  assert.deepEqual(locationCoordinates(0, -78), { latitude: 0, longitude: -78 });
  for (const coords of [[0, 0], [NaN, -80], [30, Infinity], [91, 0], [0, -181], [null, 1], [1, "2"]]) {
    assert.equal(locationCoordinates(...coords), null);
  }
  for (const input of [[""], ["%E2%80%AEcity"], ["%invalid"], ["City", "XX"], ["City", "ZZ"], ["City", "GB", "0", "0"]]) {
    assert.equal(capture(...input).captureCoordinates, null);
  }
  assert.equal(captureEstimate({ ...capture(), country: null }), null);
  assert.equal(captureEstimate({ ...capture(), city: null }).coordinates, null);
  assert.equal(captureEstimate({ ...capture(), captureCoordinates: { latitude: 0, longitude: 0 } }).coordinates, null);
});

test("fitting points across the date line keeps the nearby side of the world in view", () => {
  const points = [point(-17, 179.7), point(-17.1, -179.7)];
  const view = fitPoints(points, size);
  assert.ok(view.scale > 100_000);
  for (const p of points) {
    const { x, y } = screenPoint(p, view, size);
    assert.ok(x >= 35 && x <= size.width - 35 && y >= 63 && y <= size.height - 63);
  }
  assert.equal(point(90, 0).y, 0);
  assert.equal(point(-90, 0).y, 1);
  near(distanceKm({ latitude: 0, longitude: 179 }, { latitude: 0, longitude: -179 }), 222.390160467);
  near(distanceKm({ latitude: 43, longitude: -79 }, { latitude: 43, longitude: -79 }), 0);
});

test("zoom preserves the point under the pointer and respects the map's available detail", () => {
  const view = fitPoints([point(43, -79)], size);
  const anchor = { x: -80, y: 105 };
  const target = { x: view.x + anchor.x / view.scale, y: view.y + anchor.y / view.scale };
  for (const factor of [.5, 2, 100]) {
    const next = zoom(view, size, factor, anchor);
    const p = screenPoint(target, next, size);
    near(p.x, size.width / 2 + anchor.x);
    near(p.y, size.height / 2 + anchor.y);
    assert.ok(next.scale <= MAX_SCALE);
  }
  const country = countryView("M8120 8080L8160 8090L8140 8120Z", size);
  assert.equal(country.scale, COUNTRY_SCALE);
  assert.equal(zoom(country, size, 2, undefined, COUNTRY_SCALE).scale, COUNTRY_SCALE);
  near(country.x, 8140 / 16384);
  near(country.y, 8100 / 16384);
});

test("the projected accuracy ring fits the initial viewport even across the date line", () => {
  for (const center of [{ latitude: 65, longitude: -179.95 }, { latitude: -45, longitude: 178.5 }]) {
    const view = fitPoints(estimateBounds(center, 220), size);
    const d = radiusPath(center, 220, view, size);
    assert.doesNotMatch(d, /NaN|Infinity/);
    const ring = [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)];
    assert.equal(ring.length, 97);
    for (const [, x, y] of ring) {
      assert.ok(+x > 0 && +x < size.width && +y > 0 && +y < size.height);
    }
    assert.deepEqual(ring[0].slice(1), ring.at(-1).slice(1));
  }
});

test("clusters account for each visible record once and split on zoom", () => {
  const pins = [
    { point: point(44.23, -76.48), label: "Kingston", count: 6 },
    { point: point(44.23, -76.48), label: "Kingston", count: 1 },
    { point: point(44.23, -76.54), label: "Kingston", count: 3 },
    { point: point(51.5, -.12), label: "London", count: 8 },
  ];
  const near = { ...pins[0].point, scale: 100_000 };
  const grouped = clusterPoints(pins, near, size, 42);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].count, 10);
  assert.deepEqual(grouped[0].indices, [0, 1, 2]);
  const split = clusterPoints(pins, zoom(near, size, 6), size, 42);
  assert.deepEqual(split.map((p) => p.count), [7, 3]);
  assert.equal(clusterPoints(pins, fitPoints(pins.map((p) => p.point), size), size, 42).reduce((n, p) => n + p.count, 0), 18);
});

test("a fitted point stays visible at either Web Mercator limit", () => {
  for (const viewport of [{ width: 1070, height: 354 }, { width: 390, height: 492 }, { width: 412.6, height: 316.8 }]) {
    for (const lat of [90, -90]) {
      const p = point(lat, 73);
      const view = fitPoints([p], viewport);
      const pins = [{ point: p, label: "Projection boundary", count: 1 }];
      assert.equal(clusterPoints(pins, view, viewport, 42).length, 1);
    }
  }
});

test("street detail requests only visible, wrapped XYZ tiles without coordinates or visit data", () => {
  const view = limitView({ ...point(0, 179.99), scale: MAX_SCALE }, size);
  const tiles = streetTiles(view, size);
  const paths = new Set();
  for (const { src, x, y, side } of tiles) {
    const parsed = /^https:\/\/tile\.openstreetmap\.org\/12\/(\d+)\/(\d+)\.png$/.exec(src);
    assert.ok(parsed);
    assert.ok(Number(parsed[1]) < 4096 && Number(parsed[2]) < 4096);
    assert.ok(x < size.width && y < size.height && x + side > 0 && y + side > 0);
    paths.add(src);
  }
  assert.equal(paths.size, tiles.length);
  assert.ok(tiles.some(({ src }) => src.includes("/12/4095/")));
  assert.ok(tiles.some(({ src }) => src.includes("/12/0/")));
});

test("a city label moves around a pin, skips collisions and ignores off-screen names", () => {
  const cities = [["Kingston", 265, 150, 15], ["Other", 265, 150, 60], ["Offscreen", 590, 80, 30], ["Bath", 17, 80, 25]];
  const labels = cityLabels([{ x: 0, y: 0, side: EXTENT, data: { cities } }], size,
    [{ x: 265, y: 150, radius: 22 }], false, cityPriorities(["Kingston"]), 0);
  assert.deepEqual(labels.map((label) => label.name), ["Kingston", "Bath"]);
  assert.ok(Math.hypot(labels[0].dx, labels[0].dy) > 22);
});

test("wrapped copies share name matches but recompute priority and preserve ties on every pan", () => {
  const cities = [
    ["A", 66, 82, 60], ["Été", 110, 153, 12], ["B", 98, 226, 60], ["Ete", 92, 286, 12],
    ["Other", 110, 153, 61], ["Top", 92, 286, 63],
  ].map(([name, x, y, rank]) => [name, x * 32, y * 32, rank]);
  const west = { x: 0, y: 0, side: 512, data: { cities } };
  const east = { ...west, x: 512 };
  const preferred = cityPriorities(["eTE"]);
  const layout = (points, tiles = [west, east]) => cityLabels(tiles, { width: 768, height: 380 },
    points.map(([x, y]) => ({ x, y, radius: 14 })), true, preferred, 0).map(({ name, x }) => [name, x]);
  const tied = [["A", 66], ["B", 98], ["A", 578], ["B", 610]];
  assert.deepEqual(layout([], [west, { ...east, data: {} }]), [["Top", 92], ["Other", 110], ...tied.slice(0, 2)]);
  assert.deepEqual(layout([[110, 153], [92, 286], [622, 153], [604, 286]]),
    [["Été", 110], ["Ete", 92], ["Été", 622], ["Ete", 604], ...tied]);
  // Exactly 48 px away no longer qualifies. The second copy still gets a boost.
  assert.deepEqual(layout([[158, 153], [604, 286]]), [["Ete", 604], ["Top", 92], ["Other", 110], ["Other", 622], ...tied]);
  assert.deepEqual(layout([]), [["Top", 92], ["Top", 604], ["Other", 110], ["Other", 622], ...tied]);
});

test("a preferred name adds exactly 100 to each matching row and resets on tile or pin replacement", () => {
  const cities = [
    ["First", 44, 120, 110], ["A", 155, 120, 10], ["Middle", 232, 120, 110],
    ["A", 340, 120, 10], ["Last", 441, 120, 110],
  ];
  const pins = [155, 340].map((x) => ({ x, y: 120, radius: 14 }));
  const priority = cityPriorities(["A"]);
  const order = (names, rows = cities) => cityLabels([{ id: 23, x: 0, y: 0, side: EXTENT, data: { cities: rows } }],
    size, pins, false, names, 0).map(({ x }) => x);
  assert.deepEqual(order(priority), [44, 155, 232, 340, 441]);
  assert.deepEqual(order(cityPriorities(["Z"])), [44, 232, 441, 155, 340]);
  assert.deepEqual(order(priority, cities.map(([name, ...rest]) => [name === "A" ? "Z" : name, ...rest])),
    [44, 232, 441, 155, 340]);
});

test("labels and dots collide across cell boundaries and respect the first overlapping marker", () => {
  const cities = [
    ["Wide city name", 24, 95, 72], ["Under", 126, 106, 71], ["Pin", 191, 145, 68],
    ["Cross", 240, 145, 62], ["Move", 278, 147, 56], ["L", 405, 95, 54], ["D", 414, 95, 53],
    ["T", 395, 85, 51], ["U", 318, 235, 45], ["V", 478, 235, 44], ["Control", 18, 362, 20],
  ];
  const tile = { x: 0, y: 0, side: EXTENT, data: { cities } };
  const markers = [
    { x: 182, y: 148, radius: 21 }, { x: 192, y: 150, radius: 14 },
    ...[318, 478].flatMap((x) => [-21, 21].map((dx) => ({ x: x + dx, y: 235, radius: 10 }))),
    { x: 478, y: 212, radius: 8 },
  ];
  const layout = (pins) => cityLabels([tile], { width: 620, height: 380 }, pins, false, cityPriorities([]), 0)
    .map(({ name, dx, dy, anchor }) => [name, dx, dy, anchor]);
  assert.deepEqual(layout(markers), [
    ["Wide city name", 7, 0, "start"], ["Pin", 18, 0, "start"], ["Move", 7, 0, "start"],
    ["L", 7, 0, "start"], ["T", -7, 0, "end"], ["U", 0, -13, "middle"], ["V", 0, 13, "middle"],
  ]);
  assert.deepEqual(layout(markers.toReversed())[1], ["Pin", 21, 0, "start"]);
});
