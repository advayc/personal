import assert from "node:assert/strict";
import test from "node:test";
import { brushPixel, floodFill } from "../src/lib/floodFill.ts";

test("brush color matches RGBA bytes for short and full hex colors", () => {
  for (const color of ["#f1a", "#ff11aa"]) {
    const bytes = new Uint8Array(Uint32Array.of(brushPixel(color)).buffer);
    assert.deepEqual([...bytes], [255, 17, 170, 255]);
  }
});

test("filling each possible 3×3 region agrees with four-neighbor traversal", () => {
  for (let mask = 0; mask < 512; mask++) {
    for (let start = 0; start < 9; start++) {
      const actual = Uint32Array.from({ length: 9 }, (_, i) => (mask >> i) & 1);
      const expected = actual.slice();
      const target = expected[start];
      const stack = [start];
      while (stack.length) {
        const i = stack.pop();
        if (expected[i] !== target) continue;
        expected[i] = 2;
        if (i % 3) stack.push(i - 1);
        if (i % 3 < 2) stack.push(i + 1);
        stack.push(i - 3, i + 3);
      }
      floodFill(actual, 3, start % 3, Math.floor(start / 3), 2);
      assert.deepEqual(actual, expected);
    }
  }
});

test("same color and clicks outside the canvas leave pixels untouched", () => {
  const pixels = Uint32Array.of(4, 4, 4, 4);
  floodFill(pixels, 2, 1, 1, 4);
  floodFill(pixels, 2, 2, 0, 1);
  floodFill(pixels, 2, -1, 1, 1);
  assert.deepEqual([...pixels], [4, 4, 4, 4]);
});
