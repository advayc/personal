import assert from "node:assert/strict";
import test from "node:test";
import { blank, resolveUrl, restoreTabs, savedTabs, updateTabs } from "../src/lib/browserTabs.ts";

test("history belongs to one tab and new navigation discards its forward branch", () => {
  let state = restoreTabs(null);
  const act = action => { state = updateTabs(state, action); };
  act({ type: "navigate", url: "https://example.org/a" });
  act({ type: "open", id: "2", url: blank });
  act({ type: "navigate", url: "https://example.org/b" });
  act({ type: "switch", id: "1" });
  act({ type: "move", by: -1 });
  assert.equal(savedTabs(state)[0].url, "https://apple.com");
  act({ type: "move", by: 1 });
  assert.equal(savedTabs(state)[0].url, "https://example.org/a");
  act({ type: "move", by: -1 });
  act({ type: "navigate", url: "https://example.org/c" });
  assert.equal(state.tabs[0].pages.length, 2);
  assert.equal(savedTabs(state)[0].url, "https://example.org/c");
  act({ type: "move", by: 1 });
  assert.equal(savedTabs(state)[0].url, "https://example.org/c");
  act({ type: "close", id: "1" });
  assert.equal(state.activeId, "2");
  assert.equal(savedTabs(state)[0].url, "https://example.org/b");
  act({ type: "close", id: "2" });
  assert.equal(state.tabs.length, 1);
  assert.equal(restoreTabs(savedTabs(state)).tabs[0].pages.length, 1);
});

test("restoring valid saved tabs never replaces their address with the default", () => {
  const saved = [{ id: "a", title: "Saved", url: "https://example.org", isActive: true }];
  assert.deepEqual(savedTabs(restoreTabs([null, {}, ...saved, ...saved])), saved);
  assert.equal(restoreTabs({}).activeId, "1");
  assert.equal(restoreTabs([]).tabs.length, 1);
});

test("only the local proxy is unwrapped, and malformed addresses are safe to submit", () => {
  const origin = "https://advay.ca";
  const external = "https://example.org/api/proxy?url=https://example.net";
  assert.equal(resolveUrl(external, origin), external);
  assert.equal(resolveUrl("/api/proxy?url=" + encodeURIComponent(external), origin), external);
  assert.equal(resolveUrl("example.org?a=1", origin), "https://example.org?a=1");
  assert.equal(resolveUrl("https://", origin), "https://www.bing.com/search?q=https%3A%2F%2F");
});
