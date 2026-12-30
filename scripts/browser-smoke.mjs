import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function runBrowserSmoke(check) {
  const { origin, hostname } = new URL(process.argv[2]);
  assert.ok(["localhost", "127.0.0.1"].includes(hostname));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    await check(browser, origin);
  } finally {
    await browser.close();
  }
}

export function mockSystemRequests(page, origin) {
  return page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 204 });
    return route.continue();
  });
}
