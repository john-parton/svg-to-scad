export type Point = [number, number];
export type CubicPath = Point[];
export type Viewport = { width: number; height: number };

type Cubic = [Point, Point, Point, Point];

function interpolate(start: Point, end: Point, amount: number): Point {
  return [
    start[0] + (end[0] - start[0]) * amount,
    start[1] + (end[1] - start[1]) * amount,
  ];
}

function split(curve: Cubic, amount: number): [Cubic, Cubic] {
  const first = interpolate(curve[0], curve[1], amount);
  const second = interpolate(curve[1], curve[2], amount);
  const third = interpolate(curve[2], curve[3], amount);
  const left = interpolate(first, second, amount);
  const right = interpolate(second, third, amount);
  const middle = interpolate(left, right, amount);
  return [
    [curve[0], first, left, middle],
    [middle, right, third, curve[3]],
  ];
}

function distanceToSegment(point: Point, start: Point, end: Point): number {
  const deltaX = end[0] - start[0];
  const deltaY = end[1] - start[1];
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  const amount =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((point[0] - start[0]) * deltaX + (point[1] - start[1]) * deltaY) /
              lengthSquared,
          ),
        );
  return Math.hypot(
    point[0] - start[0] - amount * deltaX,
    point[1] - start[1] - amount * deltaY,
  );
}

export function flattenPath(path: CubicPath, tolerance: number): Point[] {
  if (!Number.isFinite(tolerance) || tolerance <= 0)
    throw new Error("Polyline tolerance must be a positive finite number.");
  if (path.length < 4 || (path.length - 1) % 3 !== 0)
    throw new Error("Expected a cubic Bézier path.");
  const result: Point[] = [path[0]];
  const flatten = (curve: Cubic, depth: number) => {
    if (
      Math.max(
        distanceToSegment(curve[1], curve[0], curve[3]),
        distanceToSegment(curve[2], curve[0], curve[3]),
      ) <= tolerance
    ) {
      result.push(curve[3]);
      return;
    }
    if (depth >= 20)
      throw new Error("Polyline tolerance is too small for this path.");
    const [left, right] = split(curve, 0.5);
    flatten(left, depth + 1);
    flatten(right, depth + 1);
  };
  for (let index = 0; index + 3 < path.length; index += 3)
    flatten(
      [path[index], path[index + 1], path[index + 2], path[index + 3]],
      0,
    );
  return result;
}

function crossings(curve: Cubic, axis: 0 | 1, edge: number): number[] {
  const [start, control1, control2, end] = curve.map(
    (point) => point[axis] - edge,
  );
  const cubic = -start + 3 * control1 - 3 * control2 + end;
  const quadratic = 3 * start - 6 * control1 + 3 * control2;
  const linear = 3 * (control1 - start);
  const evaluate = (amount: number) =>
    ((cubic * amount + quadratic) * amount + linear) * amount + start;
  const critical: number[] = [];
  const derivativeA = 3 * cubic;
  const derivativeB = 2 * quadratic;
  if (Math.abs(derivativeA) < 1e-14) {
    if (Math.abs(derivativeB) >= 1e-14) critical.push(-linear / derivativeB);
  } else {
    const discriminant = derivativeB * derivativeB - 4 * derivativeA * linear;
    if (discriminant >= 0) {
      critical.push(
        (-derivativeB - Math.sqrt(discriminant)) / (2 * derivativeA),
      );
      critical.push(
        (-derivativeB + Math.sqrt(discriminant)) / (2 * derivativeA),
      );
    }
  }
  const boundaries = [
    0,
    ...critical.filter((value) => value > 0 && value < 1).sort((a, b) => a - b),
    1,
  ];
  const tolerance =
    1e-12 *
    Math.max(
      1,
      Math.abs(start),
      Math.abs(control1),
      Math.abs(control2),
      Math.abs(end),
    );
  const roots = boundaries
    .slice(1, -1)
    .filter((value) => Math.abs(evaluate(value)) <= tolerance);
  for (let index = 0; index < boundaries.length - 1; index++) {
    let low = boundaries[index];
    let high = boundaries[index + 1];
    let lowValue = evaluate(low);
    const highValue = evaluate(high);
    if (lowValue * highValue >= 0) continue;
    for (let iteration = 0; iteration < 55; iteration++) {
      const middle = (low + high) / 2;
      const middleValue = evaluate(middle);
      if (middleValue < 0 === lowValue < 0) {
        low = middle;
        lowValue = middleValue;
      } else {
        high = middle;
      }
    }
    roots.push((low + high) / 2);
  }
  return roots;
}

export function clipPath(path: CubicPath, viewport: Viewport): CubicPath[] {
  const result: CubicPath[] = [];
  let current: CubicPath = [];
  const flush = () => {
    if (current.length > 1) result.push(current);
    current = [];
  };
  for (let index = 0; index + 3 < path.length; index += 3) {
    const curve: Cubic = [
      path[index],
      path[index + 1],
      path[index + 2],
      path[index + 3],
    ];
    const cuts = [
      ...crossings(curve, 0, 0),
      ...crossings(curve, 0, viewport.width),
      ...crossings(curve, 1, 0),
      ...crossings(curve, 1, viewport.height),
    ]
      .sort((a, b) => a - b)
      .filter(
        (value, position, values) =>
          position === 0 || value - values[position - 1] > 1e-10,
      );
    let remaining = curve;
    let previous = 0;
    for (const cut of [...cuts, 1]) {
      const [piece, rest] = split(remaining, (cut - previous) / (1 - previous));
      const middle = split(piece, 0.5)[0][3];
      if (
        middle[0] >= 0 &&
        middle[0] <= viewport.width &&
        middle[1] >= 0 &&
        middle[1] <= viewport.height
      ) {
        if (!current.length) current.push(piece[0]);
        current.push(...piece.slice(1));
      } else {
        flush();
      }
      remaining = rest;
      previous = cut;
    }
  }
  flush();
  return result;
}
