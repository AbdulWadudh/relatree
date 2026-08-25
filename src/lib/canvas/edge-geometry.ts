/**
 * Plane geometry for the edge router. Pure functions over numbers, no graph knowledge.
 *
 * Screen coordinates throughout: `+x` is inline-forward and `+y` is **down**, matching React
 * Flow's flow space and SVG. A bearing is therefore an angle where `-π/2` points at the top of
 * the screen, which reads backwards from school trigonometry and is worth stating once here
 * rather than being rediscovered at every call site.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A node's box in flow coordinates: `x`/`y` are its top-start corner, as React Flow reports. */
export interface NodeBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const TAU = Math.PI * 2;

/** Below this, a component of the direction vector is treated as zero rather than divided by. */
const EPSILON = 1e-9;

export function anchorOf(box: NodeBox): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Normalised to `[0, TAU)`, so sorting and gap arithmetic never straddle a discontinuity. */
export function normaliseAngle(angle: number): number {
  const wrapped = angle % TAU;
  return wrapped < 0 ? wrapped + TAU : wrapped;
}

/**
 * The bearing from `from` to `to`.
 *
 * Coincident points have no direction. Rather than return `atan2(0, 0)`'s zero and let two
 * edges silently share a bearing, callers get `undefined` and decide — which is the only case
 * where the natural geometry carries no information at all.
 */
export function bearingBetween(from: Point, to: Point): number | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < EPSILON && Math.abs(dy) < EPSILON) return undefined;
  return normaliseAngle(Math.atan2(dy, dx));
}

/**
 * Where a ray leaving the anchor along `bearing` crosses the card's boundary.
 *
 * The box is inflated by `clearance` first, so the stroke starts in the gutter rather than
 * touching the card, and the corner radius can be ignored — the inflation more than covers it.
 * This is the whole mechanism by which a single centre anchor never draws over its own card:
 * every edge is conceptually radial from the centre, but nothing is painted inside the box.
 */
export function exitPoint(box: NodeBox, bearing: number, clearance: number): Point {
  const anchor = anchorOf(box);
  const dx = Math.cos(bearing);
  const dy = Math.sin(bearing);
  const halfWidth = box.width / 2 + clearance;
  const halfHeight = box.height / 2 + clearance;

  const toVertical =
    Math.abs(dx) < EPSILON ? Number.POSITIVE_INFINITY : halfWidth / Math.abs(dx);
  const toHorizontal =
    Math.abs(dy) < EPSILON ? Number.POSITIVE_INFINITY : halfHeight / Math.abs(dy);
  const distance = Math.min(toVertical, toHorizontal);

  return { x: anchor.x + dx * distance, y: anchor.y + dy * distance };
}

export function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Rounded to two decimals before it reaches the path string.
 *
 * Determinism, not brevity: an unrounded float differs in its last digit between a Bun server
 * and a browser's JIT for the same inputs, and a path string that differs at all is a hydration
 * mismatch. `Number()` also collapses `-0.00` to `0`, which `toFixed` alone does not.
 */
export function roundCoordinate(value: number): number {
  return Number(value.toFixed(2));
}

export interface CubicBezier {
  readonly start: Point;
  readonly startControl: Point;
  readonly endControl: Point;
  readonly end: Point;
}

/**
 * A cubic whose tangents at both ends are the departure bearings.
 *
 * The control-point length is what makes the fan legible rather than merely correct: it holds
 * each stroke on its own bearing long enough to be told apart from its neighbours before the
 * curve turns toward its target.
 */
export function cubicAlongBearings(
  start: Point,
  startBearing: number,
  end: Point,
  endBearing: number,
  curvature: number,
  minControl: number,
  maxControl: number,
): CubicBezier {
  const span = distanceBetween(start, end);
  const length = Math.min(Math.max(span * curvature, minControl), maxControl);
  return {
    start,
    startControl: {
      x: start.x + Math.cos(startBearing) * length,
      y: start.y + Math.sin(startBearing) * length,
    },
    endControl: {
      x: end.x + Math.cos(endBearing) * length,
      y: end.y + Math.sin(endBearing) * length,
    },
    end,
  };
}

export function cubicToPath(curve: CubicBezier): string {
  const r = roundCoordinate;
  return [
    `M ${r(curve.start.x)} ${r(curve.start.y)}`,
    `C ${r(curve.startControl.x)} ${r(curve.startControl.y)}`,
    `${r(curve.endControl.x)} ${r(curve.endControl.y)}`,
    `${r(curve.end.x)} ${r(curve.end.y)}`,
  ].join(' ');
}

export function cubicAt(curve: CubicBezier, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * curve.start.x + b * curve.startControl.x + c * curve.endControl.x + d * curve.end.x,
    y: a * curve.start.y + b * curve.startControl.y + c * curve.endControl.y + d * curve.end.y,
  };
}

/**
 * The tangent angle at the curve's midpoint.
 *
 * `B'(0.5) = 0.75 · (−P₀ − P₁ + P₂ + P₃)`, so the perpendicular is available without
 * differentiating anything at runtime. Used to stand the dissolved-union ticks upright across
 * the stroke instead of at whatever angle the viewport happens to give.
 */
export function midpointTangent(curve: CubicBezier): number {
  const dx = -curve.start.x - curve.startControl.x + curve.endControl.x + curve.end.x;
  const dy = -curve.start.y - curve.startControl.y + curve.endControl.y + curve.end.y;
  if (Math.abs(dx) < EPSILON && Math.abs(dy) < EPSILON) return 0;
  return Math.atan2(dy, dx);
}

export function containsPoint(box: NodeBox, point: Point): boolean {
  return (
    point.x >= box.x &&
    point.x <= box.x + box.width &&
    point.y >= box.y &&
    point.y <= box.y + box.height
  );
}
