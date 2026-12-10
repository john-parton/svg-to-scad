import assert from "node:assert/strict";
import { test } from "node:test";
import { clipPath, flattenPath } from "./clipping.ts";

const viewport = { width: 10, height: 10 };
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test("clips a line to the viewport", () => {
  const paths = clipPath(
    [
      [-5, 5],
      [0, 5],
      [10, 5],
      [15, 5],
    ],
    viewport,
  );
  assert.equal(paths.length, 1);
  close(paths[0][0][0], 0);
  close(paths[0].at(-1)[0], 10);
});

test("splits a curve that leaves and re-enters", () => {
  const paths = clipPath(
    [
      [5, 5],
      [20, 5],
      [20, 5],
      [5, 5],
    ],
    viewport,
  );
  assert.equal(paths.length, 2);
  close(paths[0].at(-1)[0], 10);
  close(paths[1][0][0], 10);
  for (const path of paths) assert.equal((path.length - 1) % 3, 0);
});

test("clips a stationary crossing", () => {
  const paths = clipPath(
    [
      [1, 5],
      [-1, 5],
      [1, 5],
      [-1, 5],
    ],
    viewport,
  );
  assert.equal(paths.length, 1);
  close(paths[0].at(-1)[0], 0);
});

test("retains boundary curves and removes outside curves", () => {
  const boundary = [
    [0, 0],
    [3, 0],
    [7, 0],
    [10, 0],
  ];
  assert.deepEqual(clipPath(boundary, viewport), [boundary]);
  assert.deepEqual(
    clipPath(
      [
        [-5, -1],
        [0, -1],
        [10, -1],
        [15, -1],
      ],
      viewport,
    ),
    [],
  );
});

test("flattens straight segments without extra points", () => {
  const path = [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [3, 1],
    [3, 2],
    [3, 3],
  ];
  assert.deepEqual(flattenPath(path, 0.01), [
    [0, 0],
    [3, 0],
    [3, 3],
  ]);
});

test("adapts curved and looping segments to tolerance", () => {
  const path = [
    [0, 0],
    [0, 10],
    [10, 10],
    [10, 0],
  ];
  const coarse = flattenPath(path, 1);
  const fine = flattenPath(path, 0.01);
  assert.ok(fine.length > coarse.length);
  assert.deepEqual(fine[0], path[0]);
  assert.deepEqual(fine.at(-1), path.at(-1));
  assert.ok(
    flattenPath(
      [
        [0, 0],
        [10, 0],
        [-10, 0],
        [0, 0],
      ],
      0.1,
    ).length > 2,
  );
});

test("rejects invalid tolerances", () => {
  for (const tolerance of [0, -1, Infinity, NaN])
    assert.throws(() =>
      flattenPath(
        [
          [0, 0],
          [1, 0],
          [2, 0],
          [3, 0],
        ],
        tolerance,
      ),
    );
});

test("curve samples stay within the requested polyline tolerance", () => {
  const curve = [
    [0, 0],
    [12, 24],
    [-8, 24],
    [5, 0],
  ];
  const tolerance = 0.05;
  const points = flattenPath(curve, tolerance);
  const distanceToLine = (point, start, end) => {
    const dx = end[0] - start[0],
      dy = end[1] - start[1];
    const length = dx * dx + dy * dy;
    const amount = length
      ? Math.max(
          0,
          Math.min(
            1,
            ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / length,
          ),
        )
      : 0;
    return Math.hypot(
      point[0] - start[0] - amount * dx,
      point[1] - start[1] - amount * dy,
    );
  };
  for (let index = 0; index <= 1000; index++) {
    const amount = index / 1000,
      remaining = 1 - amount;
    const point = [0, 1].map(
      (axis) =>
        remaining ** 3 * curve[0][axis] +
        3 * remaining ** 2 * amount * curve[1][axis] +
        3 * remaining * amount ** 2 * curve[2][axis] +
        amount ** 3 * curve[3][axis],
    );
    const distance = Math.min(
      ...points
        .slice(1)
        .map((end, index) => distanceToLine(point, points[index], end)),
    );
    assert.ok(distance <= tolerance + 1e-9, `${distance} > ${tolerance}`);
  }
});

test("flattening clipped curves preserves open boundary endpoints", () => {
  const clipped = clipPath(
    [
      [-5, 5],
      [0, 0],
      [10, 10],
      [15, 5],
    ],
    viewport,
  );
  assert.equal(clipped.length, 1);
  const flattened = flattenPath(clipped[0], 0.01);
  close(flattened[0][0], 0);
  close(flattened.at(-1)[0], 10);
  assert.notDeepEqual(flattened[0], flattened.at(-1));
});
