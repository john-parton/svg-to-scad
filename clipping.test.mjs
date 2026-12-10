import assert from "node:assert/strict";
import { test } from "node:test";
import { clipPath } from "./clipping.ts";

const viewport = { width: 10, height: 10 };
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test("clips a line to the viewport", () => {
  const paths = clipPath([[-5, 5], [0, 5], [10, 5], [15, 5]], viewport);
  assert.equal(paths.length, 1);
  close(paths[0][0][0], 0);
  close(paths[0].at(-1)[0], 10);
});

test("splits a curve that leaves and re-enters", () => {
  const paths = clipPath([[5, 5], [20, 5], [20, 5], [5, 5]], viewport);
  assert.equal(paths.length, 2);
  close(paths[0].at(-1)[0], 10);
  close(paths[1][0][0], 10);
  for (const path of paths) assert.equal((path.length - 1) % 3, 0);
});

test("clips a stationary crossing", () => {
  const paths = clipPath([[1, 5], [-1, 5], [1, 5], [-1, 5]], viewport);
  assert.equal(paths.length, 1);
  close(paths[0].at(-1)[0], 0);
});

test("retains boundary curves and removes outside curves", () => {
  const boundary = [[0, 0], [3, 0], [7, 0], [10, 0]];
  assert.deepEqual(clipPath(boundary, viewport), [boundary]);
  assert.deepEqual(clipPath([[-5, -1], [0, -1], [10, -1], [15, -1]], viewport), []);
});