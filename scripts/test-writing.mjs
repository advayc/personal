import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { visit } from "unist-util-visit";
import { compileWriting } from "../src/lib/compileWriting.ts";
import { writings } from "../src/content/writing/index.ts";

function elements(tree, tag) {
  const nodes = [];
  visit(tree, "element", node => {
    if (!tag || tag === node.tagName) nodes.push(node);
  });
  return nodes;
}

for (const entry of writings) {
  test(`${entry.slug} has unique targets for every local link`, () => {
    const markdown = readFileSync(new URL("../src/content/writing/" + entry.markdownFile, import.meta.url), "utf8");
    const { tree, headings } = compileWriting(markdown);
    const targets = new Set();
    for (const { properties } of elements(tree)) {
      const id = properties.id || properties["data-writing-anchor"];
      if (!id) continue;
      assert.ok(!targets.has(id), `duplicate #${id}`);
      targets.add(id);
    }
    for (const { id } of headings) assert.ok(targets.has(id), id);
    for (const { properties: { href } } of elements(tree, "a")) {
      if (href?.startsWith("#")) assert.ok(targets.has(href.slice(1)), href);
    }
  });
}

test("references preserve existing links, code, prose and the URL policy", () => {
  const { tree } = compileWriting(
    "5:1 [**Figure 2**](https://example.org) `Figure 3` Figure 4, Tables 2–3. [bad](javascript:alert(1))",
  );
  const links = elements(tree, "a").map(a => a.properties.href);
  assert.deepEqual(links, ["https://example.org", "#figure-4", "#table-2", ""]);
  assert.equal(elements(tree, "code")[0].children[0].value, "Figure 3");
  let text = "";
  visit(tree, "text", node => { text += node.value; });
  assert.match(text, /^5:1 /);
});

test("article dates stay the same on both sides of UTC", async () => {
  const original = process.env.TZ;
  try {
    for (const zone of ["Asia/Tokyo", "America/Toronto"]) {
      process.env.TZ = zone;
      // Construct the module's formatter after changing the local time zone.
      const { formatWritingDate } = await import(`../src/content/writing/index.ts?tz=${zone}`);
      assert.equal(formatWritingDate("2026-10-22"), "Oct 22, 2026", zone);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});
