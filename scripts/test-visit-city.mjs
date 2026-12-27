import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Reader } from "mmdb-lib";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "visit-city-"));
  const env = process.env.NODE_ENV;
  t.after(() => {
    if (env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env;
    rmSync(root, { recursive: true, force: true });
  });
  process.env.NODE_ENV = "production";
  t.mock.method(process, "cwd", () => root);
  mkdirSync(join(root, ".visit-data"));
  const file = join(root, ".visit-data", "dbip-city.mmdb");
  const open = t.mock.method(Reader.prototype, "load", function (data) {
    this.metadata = { databaseType: data.toString(), buildEpoch: new Date("2026-01-01") };
  });
  return { file, open };
}

test("separate production bundles share one lazy city reader, including concurrent opens", async (t) => {
  const { file, open } = fixture(t);
  writeFileSync(file, "DBIP-City-Lite");
  // Distinct module instances, like the page and API server bundles.
  const admin = await import("../src/lib/visits/localCity.ts?admin");
  const api = await import("../src/lib/visits/localCity.ts?api");
  assert.equal(await api.localCity("127.0.0.1"), null);
  assert.equal(open.mock.callCount(), 0);

  const [first, second] = await Promise.all([admin.loadCityDirectory(), api.loadCityDirectory()]);
  assert.equal(first.edition, "2026-01-01");
  assert.equal(first, second);
  assert.equal(await api.loadCityDirectory(), first);
  assert.equal(open.mock.callCount(), 1);

  const lookup = t.mock.method(Reader.prototype, "getWithPrefixLength", () => [{ country: { iso_code: "CA" } }, 24]);
  const estimate = await api.localCity("8.8.8.8");
  assert.equal(estimate.country, "CA");
  assert.notEqual(await admin.localCity("8.8.8.8"), estimate);
  assert.equal(lookup.mock.callCount(), 2);
});

test("a failed load stays local to its bundle and development reloads get fresh readers", async (t) => {
  const { file, open } = fixture(t);
  const admin = await import("../src/lib/visits/localCity.ts?missing");
  const api = await import("../src/lib/visits/localCity.ts?recovered");
  assert.equal(await admin.loadCityDirectory(), null);
  writeFileSync(file, "DBIP-City-Lite");
  const recovered = await api.loadCityDirectory();
  assert.ok(recovered);
  assert.equal(await admin.loadCityDirectory(), recovered);

  process.env.NODE_ENV = "development";
  const dev = await import("../src/lib/visits/localCity.ts?dev");
  const reloaded = await import("../src/lib/visits/localCity.ts?reloaded");
  assert.notEqual(await dev.loadCityDirectory(), await reloaded.loadCityDirectory());
  assert.equal(open.mock.callCount(), 3);
});
