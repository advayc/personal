import assert from "node:assert/strict";
import test from "node:test";
import { cityLabels } from "../src/components/maps/atlas.ts";
import {
  COUNTRY_SCALE, EXTENT, MAX_SCALE, clusterPoints, countryView, distanceKm, estimateBounds,
  fitPoints, limitView, project, radiusPath, screenPoint, streetTiles, zoom,
} from "../src/components/maps/mapGeometry.ts";
import { captureEstimate, locationCoordinates } from "../src/lib/visits/locationEvidence.ts";
import { captureLocation } from "../src/lib/visits/captureLocation.ts";

const size = { width: 540, height: 340 };
const point = (latitude, longitude) => project({ latitude, longitude });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} differs from ${b}`);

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
    [{ x: 265, y: 150, radius: 22 }], false, ["Kingston"], 0);
  assert.deepEqual(labels.map((label) => label.name), ["Kingston", "Bath"]);
  assert.ok(Math.hypot(labels[0].dx, labels[0].dy) > 22);
});
