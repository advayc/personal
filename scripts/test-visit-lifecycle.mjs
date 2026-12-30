import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";
import test from "node:test";
import { createVisitTracker } from "../src/lib/visits/browserView.ts";
import { visitUuid } from "../src/lib/visits/shared.ts";

function events() {
  const listeners = new Map();
  return {
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    },
    removeEventListener(type, handler) { listeners.get(type)?.delete(handler); },
    emit(type, fields = {}) { for (const handler of listeners.get(type) ?? []) handler(fields); },
    count(type) { return listeners.get(type)?.size ?? 0; },
  };
}

// Simulate document and network events without using a real site, timer, or analytics store.
function browser(t) {
  const calls = [];
  const requests = [];
  const retries = [];
  const storage = new Map();
  const window = { ...events(), setTimeout: (callback) => retries.push(callback) };
  const document = { ...events(), visibilityState: "visible", referrer: "https://github.com/example/project?private=1" };
  const navigator = { webdriver: false };
  const navigation = { type: "navigate" };
  const env = { window, document, navigator, navigation, storage, calls, retries, reply: () => new Response(null, { status: 204 }) };
  const originals = new Map();
  function replace(name, value) {
    if (!originals.has(name)) originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, value });
  }
  replace("window", window);
  replace("document", document);
  replace("navigator", navigator);
  replace("performance", { getEntriesByType: () => [navigation] });
  replace("sessionStorage", { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) });
  replace("fetch", async (url, options) => {
    requests.push({ url, options });
    calls.push(JSON.parse(options.body));
    return env.reply();
  });
  const observe = createVisitTracker();
  let cleanup;
  env.open = (path, eligible = true) => {
    cleanup?.();
    window.location = new URL(path, "https://www.advay.ca");
    cleanup = observe(window.location.pathname, eligible);
  };
  env.show = () => { document.visibilityState = "visible"; document.emit("visibilitychange"); };
  env.input = () => document.emit("pointerdown", { isTrusted: true });
  env.restore = () => {
    window.emit("pagehide", { persisted: true });
    window.emit("pageshow", { persisted: true });
  };
  env.replace = replace;
  t.after(() => {
    cleanup?.();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
    // The tracker catches fetch failures, so assert outside the mock.
    for (const { url, options } of requests) {
      assert.equal(url, "/api/visits/collect");
      assert.equal(options.method, "POST");
      assert.equal(options.keepalive, true);
      assert.equal(options.referrerPolicy, "origin");
    }
  });
  return env;
}

test("effect replay, backgrounding and fast route changes count each visible view once", (t) => {
  const b = browser(t);
  b.open("/?ref=company");
  b.open("/?ref=company");
  b.window.emit("pageshow", { persisted: false });
  b.document.visibilityState = "hidden";
  b.document.emit("visibilitychange");
  b.show();
  b.open("/projects");
  b.open("/writing");
  b.open("/");
  assert.deepEqual(b.calls.map((call) => [call.path, call.navigation, call.previousPath]), [
    ["/", "navigate", undefined], ["/projects", "spa", "/"], ["/writing", "spa", "/projects"], ["/", "spa", "/writing"],
  ]);
  assert.equal(b.calls[0].referrer, "github.com");
  assert.equal(b.calls[0].refTag, "company");
  assert.equal(b.calls[1].internal, true);
  assert.equal(new Set(b.calls.map(({ eventId }) => eventId)).size, 4);
  assert.equal(new Set(b.calls.map(({ sessionId }) => sessionId)).size, 1);
  assert.deepEqual(b.calls.map(({ sequence }) => sequence), [1, 2, 3, 4]);
  const firstId = b.calls[0].eventId;
  assert.equal(b.calls[0].documentViewId, undefined);
  assert.deepEqual(b.calls.slice(1).map((view) => view.documentViewId), [firstId, firstId, firstId]);
  assert.equal(b.window.count("pagehide"), 1);
  assert.equal(b.window.count("pageshow"), 1);
  b.restore();
  assert.equal(b.calls.length, 5);
  assert.equal(b.calls[4].path, "/");
  assert.equal(b.calls[4].documentViewId, firstId);
  assert.equal(b.calls[4].sequence, 5);
  b.open("/admin", false);
  assert.equal(b.window.count("pagehide"), 0);
  assert.equal(b.window.count("pageshow"), 0);
  assert.equal(b.document.count("visibilitychange"), 0);
  assert.equal(b.document.count("pointerdown"), 0);
  b.restore();
  assert.equal(b.calls.length, 5);
});

test("hidden and prerendered documents wait for activation, even on restore", (t) => {
  const b = browser(t);
  b.document.visibilityState = "hidden";
  b.open("/projects");
  b.input();
  b.open("/writing");
  b.document.prerendering = true;
  b.show();
  b.input();
  assert.equal(b.calls.length, 0);
  assert.equal(b.storage.size, 0);
  b.document.prerendering = false;
  b.document.emit("prerenderingchange");
  b.document.visibilityState = "hidden";
  b.restore();
  assert.equal(b.calls.length, 1);
  b.show();
  b.show();
  assert.deepEqual(b.calls.map(({ path }) => path), ["/writing", "/writing"]);
  assert.equal(b.calls[0].referrer, "github.com");
  assert.equal(b.calls[0].navigation, "navigate");
  assert.equal(b.calls[0].previousPath, undefined);
  assert.equal(b.calls[1].navigation, "restore");
  assert.equal(b.calls[0].documentViewId, undefined);
  assert.equal(b.calls[1].documentViewId, b.calls[0].eventId);
});

test("a hidden intermediate route does not replace the last visible page", (t) => {
  const b = browser(t);
  b.open("/?ref=example");
  b.document.visibilityState = "hidden";
  b.open("/projects");
  b.open("/writing");
  b.show();
  assert.deepEqual(b.calls.map(({ path, previousPath, sequence }) => [path, previousPath, sequence]), [
    ["/", undefined, 1], ["/writing", "/", 2],
  ]);
  assert.equal(b.calls[1].documentViewId, b.calls[0].eventId);
});

test("a document stays linked only within the active tab session", (t) => {
  const b = browser(t);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  b.open("/?ref=original");
  now += 29 * 60_000;
  b.restore();
  now += 30 * 60_000;
  b.restore();
  b.open("/projects");
  const [landing, beforeExpiry, afterExpiry, next] = b.calls;
  assert.equal(beforeExpiry.documentViewId, landing.eventId);
  assert.equal(beforeExpiry.sessionId, landing.sessionId);
  assert.notEqual(afterExpiry.sessionId, landing.sessionId);
  assert.equal(afterExpiry.documentViewId, undefined);
  assert.equal(afterExpiry.refTag, undefined);
  assert.equal(next.sessionId, afterExpiry.sessionId);
  assert.equal(next.documentViewId, afterExpiry.eventId);
  assert.deepEqual(b.calls.map(({ sequence }) => sequence), [1, 2, 1, 2]);
});

test("an opt-out clears the document pointer and skips all views while active", (t) => {
  const b = browser(t);
  b.open("/");
  b.navigator.globalPrivacyControl = true;
  b.restore();
  b.open("/writing");
  b.input();
  assert.equal(b.calls.length, 1);
  b.navigator.globalPrivacyControl = false;
  b.open("/projects");
  b.restore();
  assert.equal(b.calls.length, 3);
  assert.equal(b.calls[1].documentViewId, undefined);
  assert.equal(b.calls[2].documentViewId, b.calls[1].eventId);
});

test("an opt-out during a cache restore breaks the link before the next route", (t) => {
  const b = browser(t);
  b.open("/?ref=original");
  b.navigator.globalPrivacyControl = true;
  b.restore();
  b.input();
  assert.equal(b.calls.length, 1);
  b.navigator.globalPrivacyControl = false;
  b.open("/projects");
  b.open("/writing");
  assert.equal(b.calls.length, 3);
  assert.equal(b.calls[1].documentViewId, undefined);
  assert.equal(b.calls[2].documentViewId, b.calls[1].eventId);
});

test("no document pointer without tab storage or on WebDriver views", (t) => {
  const b = browser(t);
  b.open("/");
  b.navigator.webdriver = true;
  b.open("/projects");
  b.restore();
  b.navigator.webdriver = false;
  b.replace("sessionStorage", { getItem() { throw new Error("disabled"); } });
  b.open("/writing");
  b.restore();
  assert.equal(b.calls.length, 5);
  for (const call of b.calls.slice(1)) {
    assert.equal(call.documentViewId, undefined);
    assert.equal(call.sessionId, undefined);
    assert.equal(call.sequence, undefined);
  }
});

test("restores get a new ID, retain the tab, and never repeat stale landing evidence", async (t) => {
  const b = browser(t);
  b.reply = () => Response.json({ receipt: "signed-token" });
  b.open("/?ref=company&utm_source=github&utm_campaign=summer&gclid=secret");
  b.restore();
  b.window.emit("pageshow", { persisted: true });
  const [first, second] = b.calls;
  assert.equal(second.navigation, "restore");
  assert.notEqual(first.eventId, second.eventId);
  assert.equal(first.sessionId, second.sessionId);
  assert.equal(second.documentViewId, first.eventId);
  assert.equal(JSON.stringify(first).includes("secret"), false);
  assert.equal(second.previousPath, undefined);
  for (const key of ["referrer", "referrerPath", "refTag", "utmSource", "utmCampaign", "clickMarker"]) {
    assert.ok(first[key]);
    assert.equal(second[key], undefined);
  }
  await settle();
  b.document.emit("wheel", { isTrusted: false });
  assert.equal(b.calls.length, 2);
  b.input();
  b.input();
  assert.deepEqual(b.calls[2], { eventId: second.eventId, path: "/", interactionReceipt: "signed-token" });
  assert.equal(b.calls.length, 3);
});

test("trusted input before a delayed receipt upgrades exactly the original view after navigation", async (t) => {
  const b = browser(t);
  const pending = Promise.withResolvers();
  b.reply = () => pending.promise;
  b.open("/projects");
  b.input();
  b.input();
  b.reply = () => new Response(null, { status: 204 });
  b.open("/writing");
  pending.resolve(Response.json({ receipt: "first-only" }));
  await settle();
  assert.equal(b.calls.length, 3);
  assert.deepEqual(b.calls[2], { eventId: b.calls[0].eventId, path: "/projects", interactionReceipt: "first-only" });
});

test("transient failures retry once with the original IDs and respect a subsequent opt-out", async (t) => {
  const b = browser(t);
  b.reply = () => new Response(null, { status: 503 });
  b.open("/");
  await settle();
  assert.equal(b.retries.length, 1);
  b.retries.shift()();
  await settle();
  assert.equal(b.calls.length, 2);
  assert.deepEqual(b.calls[0], b.calls[1]);
  assert.equal(b.retries.length, 0);
  b.reply = () => { throw new Error("offline"); };
  b.open("/writing");
  await settle();
  b.navigator.globalPrivacyControl = true;
  b.retries.shift()();
  b.restore();
  b.open("/projects");
  await settle();
  assert.equal(b.calls.length, 3);
});

test("no late input update after an opt-out or repeat writes without an event ID", async (t) => {
  const b = browser(t);
  b.reply = () => Response.json({ receipt: "signed-token" });
  b.open("/writing");
  b.input();
  b.navigator.doNotTrack = "1";
  await settle();
  assert.equal(b.calls.length, 1);
  b.navigator.doNotTrack = "0";
  b.replace("crypto", undefined);
  b.reply = () => new Response(null, { status: 503 });
  b.open("/projects");
  await settle();
  assert.equal(b.calls[1].eventId, undefined);
  assert.equal(b.calls[1].requestReceipt, false);
  assert.equal(b.retries.length, 0);
});

test("expired retries stay dropped even if the browser resumes", async (t) => {
  const b = browser(t);
  const now = Date.now();
  b.reply = () => new Response(null, { status: 503 });
  b.open("/");
  await settle();
  t.mock.method(Date, "now", () => now + 60_000);
  b.retries.shift()();
  await settle();
  assert.equal(b.calls.length, 1);
});

test("DNT, GPC, error routes, storage denial and WebDriver", (t) => {
  const b = browser(t);
  b.navigator.doNotTrack = "1";
  b.open("/");
  b.navigator.doNotTrack = "0";
  b.navigator.globalPrivacyControl = true;
  b.open("/projects");
  b.navigator.globalPrivacyControl = false;
  b.open("/writing/missing", false);
  b.open("/privacy");
  assert.equal(b.storage.size, 0);
  assert.equal(b.calls.length, 0);
  b.navigator.webdriver = true;
  b.open("/systems");
  b.input();
  assert.deepEqual(b.calls[0].signals, { interacted: false, webdriver: true });
  assert.equal(b.calls[0].requestReceipt, false);
  assert.equal(b.calls[0].sessionId, undefined);
  assert.equal(b.storage.size, 0);
  b.navigator.webdriver = false;
  b.replace("sessionStorage", { getItem: () => { throw new Error("denied"); } });
  b.open("/writing");
  assert.equal(b.calls[1].sessionId, undefined);
  assert.ok(visitUuid(b.calls[1].eventId));
});

for (const type of ["reload", "back_forward", "unsupported"]) {
  test(`navigation timing ${type} and secure ID fallback`, (t) => {
    const b = browser(t);
    b.navigation.type = type;
    b.replace("crypto", { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });
    b.open("/");
    assert.equal(b.calls[0].navigation, type === "unsupported" ? undefined : type);
    assert.ok(visitUuid(b.calls[0].sessionId));
    assert.ok(visitUuid(b.calls[0].eventId));
  });
}
