import assert from "node:assert/strict";
import { globSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { getPageStaticInfo } from "next/dist/build/analysis/get-page-static-info.js";
import { getMiddlewareRouteMatcher } from "next/dist/shared/lib/router/utils/middleware-route-matcher.js";
import nextConfig from "../next.config.mjs";
import { writings } from "../src/content/writing/index.ts";
import { projects } from "../src/lib/projects.ts";

// Compile the actual static config, including Next's optional slash and data route handling.
const { middleware } = await getPageStaticInfo({
  pageFilePath: fileURLToPath(new URL("../src/middleware.ts", import.meta.url)),
  page: "/middleware", pageType: "pages", nextConfig,
});
const match = getMiddlewareRouteMatcher(middleware.matchers);
const matches = (path) => match(path, { headers: {} }, {});

test("visit middleware covers published pages and future slugs with or without a trailing slash", () => {
  const pages = [
    "/", "/projects", "/writing", "/systems", "/archive", "/versions/1", "/versions/2",
    ...projects.map(({ slug }) => `/projects/${slug}`),
    ...writings.map(({ slug }) => `/writing/${slug}`),
    "/projects/9", `/writing/${"a".repeat(100)}`,
  ];
  for (const path of pages) {
    assert.ok(matches(path), path);
    if (path !== "/") assert.ok(matches(`${path}/`), `${path}/`);
  }
  assert.ok(matches("/_next/data/build/projects/67-detector.json"));
  assert.ok(matches("/_next/data/build/writing/lossy-compression.json"));
});

test("visit middleware skips static media, nested paths and untracked routes", () => {
  const assets = globSync("{projects,writing}/**/*.*", { cwd: new URL("../public/", import.meta.url) });
  assert.ok(assets.length > 0);
  for (const asset of assets) assert.equal(matches(`/${asset.replaceAll("\\", "/")}`), false, asset);
  for (const path of [
    "/projects/a/b", "/writing/a/b", `/projects/${"a".repeat(101)}`,
    "/versions", "/versions/3", "/versions/2/asset", "/admin", "/api/visits/collect", "/privacy",
  ]) {
    assert.equal(matches(path), false, path);
  }
});
