/**
 * Orthogonal family-tree routing: one shared bus per set of children, with short stubs.
 *
 * ## Why this replaced grid pathfinding
 *
 * The previous router A*-searched a rasterised grid for a path around every card. It avoided cards,
 * which was the point, and it was still wrong for three reasons that only showed up in use.
 *
 * *It could not draw the shape a family tree has.* A* optimises one edge in isolation, so two
 * children of the same couple got two unrelated wandering routes. A real family chart draws them as
 * one figure: a drop from the parents, a horizontal bar, and a short stub down to each child. That
 * is not an optimisation of independent paths, it is a constraint between them.
 *
 * *The path changed when you let go.* Searching the grid for every edge on every pointer-move is far
 * too much work for a frame, so routing was skipped during a drag and a cheap stepped line stood in.
 * The line you dragged was therefore never the line you got, and it visibly snapped on release.
 *
 * *It was expensive to be merely correct.* Every path here is four points of arithmetic. There is
 * nothing worth skipping during a drag, so the path under the pointer is the path on release.
 *
 * ## Why it does not need to know about obstacles
 *
 * It routes in the gutters. A descent bus sits in the empty band above the child's row, and the
 * verticals only ever run between a card's own edge and that band, so a path cannot cross a card the
 * layout placed. Dragging a card into a gutter will put a line over it — that is the user moving a
 * card into a lane, and honest feedback that they did.
 *
 * Pure and dependency-free, like everything under `lib/`.
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export const JUNCTION = {
  /** Height of the band above a row where descent buses run. */
  childStub: 44,
  /** Separation between the buses of two parents of one child, so both colours stay visible. */
  busGap: 13,
  /** Corner rounding, clamped per corner to half the shorter adjoining segment. */
  cornerRadius: 10,
  /** How far below a row a partnership detours when the couple is not adjacent. */
  partnerDetour: 30,
  /** Beyond this multiple of card width, a partnership stops going straight across. */
  adjacentSpan: 1.7,
} as const;

export function centreX(box: Box): number {
  return box.x + box.width / 2;
}

export function bottomY(box: Box): number {
  return box.y + box.height;
}

function same(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
}

/** A repeated point would make a zero-length segment, and a zero-length arc is undrawable. */
function dedupe(points: readonly Point[]): readonly Point[] {
  const out: Point[] = [];
  for (const point of points) {
    const previous = out.at(-1);
    if (previous !== undefined && same(previous, point)) continue;
    out.push(point);
  }
  return out;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function towards(from: Point, to: Point, length: number): Point {
  const span = distance(from, to);
  if (span === 0) return from;
  const ratio = length / span;
  return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
}

/**
 * An SVG path through the points, with every corner rounded.
 *
 * The radius is clamped to half the shorter of the two segments meeting at a corner, which is what
 * keeps a tight turn — a short jog between two long runs — from producing an arc that overshoots
 * back past the point it came from.
 */
export function orthogonalPath(
  points: readonly Point[],
  radius: number = JUNCTION.cornerRadius,
): string {
  const pts = dedupe(points);
  const first = pts.at(0);
  const last = pts.at(-1);
  if (first === undefined || last === undefined || pts.length < 2) return '';

  let path = `M ${first.x},${first.y}`;
  for (let index = 1; index < pts.length - 1; index += 1) {
    const previous = pts[index - 1];
    const corner = pts[index];
    const next = pts[index + 1];
    if (previous === undefined || corner === undefined || next === undefined) continue;

    const limit = Math.min(distance(previous, corner), distance(corner, next)) / 2;
    const r = Math.min(radius, limit);
    const entry = towards(corner, previous, r);
    const exit = towards(corner, next, r);
    path += ` L ${entry.x},${entry.y} Q ${corner.x},${corner.y} ${exit.x},${exit.y}`;
  }
  return `${path} L ${last.x},${last.y}`;
}

/**
 * Parent to child: down, along the shared bus, then down again.
 *
 * @param coParent The child's other parent, when the two are partners. See below.
 * @param busIndex Which parent of this child this is, counted in a stable order. The bus is keyed to
 *                 the *child*, so every parentage line into one child shares a Y and the two children
 *                 of one couple share a bar — which is what makes the figure read as one junction
 *                 rather than as two coincidental paths. The index lifts each parent's bus clear of
 *                 the others so both relation colours stay visible.
 */
export function descentPoints(
  parent: Box,
  child: Box,
  busIndex: number,
  coParent?: Box,
): readonly Point[] {
  /*
   * A couple drops once, and the drop hangs off the bar that joins them.
   *
   * Two parents of one child used to send two independent verticals down from their own centres, so a
   * family of two parents and two children drew four drops where a real chart draws one. Merging them
   * at the couple's midpoint fixed the count and broke something worse: the midpoint sits in the *gap
   * between* the two cards, so the line began in empty canvas, touching neither parent. It looked
   * disconnected because it was.
   *
   * `coupleBar` is the fix and the reason it is shared: the descent starts on the very bar
   * `partnershipPoints` draws, at that bar's own y, so the start point is always on a stroke that
   * reaches both cards.
   *
   * With no bar — no partner recorded, or a couple dragged too far apart to be joined by one — the
   * line starts at this parent's own bottom edge. Two parents then draw two verticals converging on
   * the shared bus, which is one line more than ideal and still attached to a card, and attached is
   * the property that matters.
   */
  const bar = coParent === undefined ? null : coupleBar(parent, coParent);
  const startX =
    bar === null || coParent === undefined
      ? centreX(parent)
      : (centreX(parent) + centreX(coParent)) / 2;
  const startY = bar === null ? bottomY(parent) : bar.y;
  const endX = centreX(child);
  const endY = child.y;

  const wanted = endY - JUNCTION.childStub - busIndex * JUNCTION.busGap;
  /*
   * A dragged card can sit level with or below its own parent, and a bus above the child would then
   * be above the parent too — the line would leave the parent's bottom edge and immediately double
   * back up through it. Splitting the difference keeps the figure monotonic in that case.
   */
  const busY = wanted > startY ? wanted : (startY + endY) / 2;

  return [
    { x: startX, y: startY },
    { x: startX, y: busY },
    { x: endX, y: busY },
    { x: endX, y: endY },
  ];
}

/** A bar drawn in the gap between two adjacent cards, joining their facing edges. */
export interface CoupleBar {
  readonly y: number;
  readonly fromX: number;
  readonly toX: number;
}

/**
 * The bar that joins a couple, or null when they are too far apart to be joined by one.
 *
 * The single definition of couple adjacency, and it has to stay single. A descent hangs off this bar,
 * so if this and `partnershipPoints` disagreed by even one condition the drop would start where no
 * bar was drawn -- which is exactly the bug it exists to prevent.
 */
export function coupleBar(a: Box, b: Box): CoupleBar | null {
  if (Math.abs(a.y - b.y) >= a.height / 2) return null;

  const [left, right] = centreX(a) <= centreX(b) ? [a, b] : [b, a];
  const gap = right.x - (left.x + left.width);
  if (gap < 0 || gap > left.width * JUNCTION.adjacentSpan) return null;

  return { y: left.y + left.height / 2, fromX: left.x + left.width, toX: right.x };
}

/**
 * Partner to partner: a short bar between adjacent cards, or a detour beneath the row.
 *
 * Adjacency is the common case now that the layout seats couples together, and a bar in the gap
 * between two cards is the clearest thing a marriage can be drawn as. When they are further apart —
 * dragged, or seated apart because both spouses had siblings to stay near — the line drops into the
 * band below the row instead of cutting through whoever sits between them.
 */
export function partnershipPoints(a: Box, b: Box): readonly Point[] {
  const bar = coupleBar(a, b);
  if (bar !== null) {
    return [
      { x: bar.fromX, y: bar.y },
      { x: bar.toX, y: bar.y },
    ];
  }

  const [left, right] = centreX(a) <= centreX(b) ? [a, b] : [b, a];

  if (Math.abs(a.y - b.y) >= a.height / 2) {
    const midY = (bottomY(left) + right.y) / 2;
    return [
      { x: centreX(left), y: bottomY(left) },
      { x: centreX(left), y: midY },
      { x: centreX(right), y: midY },
      { x: centreX(right), y: right.y },
    ];
  }

  const detourY = Math.max(bottomY(left), bottomY(right)) + JUNCTION.partnerDetour;
  return [
    { x: centreX(left), y: bottomY(left) },
    { x: centreX(left), y: detourY },
    { x: centreX(right), y: detourY },
    { x: centreX(right), y: bottomY(right) },
  ];
}

/** Midpoint measured along the drawn figure, for anything that wants to sit on the edge. */
export function midpointOf(points: readonly Point[]): Point {
  const pts = dedupe(points);
  const fallback: Point = { x: 0, y: 0 };
  if (pts.length < 2) return pts.at(0) ?? fallback;

  const total = pts.slice(1).reduce((sum, point, index) => {
    const previous = pts[index];
    return previous === undefined ? sum : sum + distance(previous, point);
  }, 0);

  let travelled = 0;
  for (let index = 1; index < pts.length; index += 1) {
    const from = pts[index - 1];
    const to = pts[index];
    if (from === undefined || to === undefined) continue;
    const segment = distance(from, to);
    if (travelled + segment >= total / 2) return towards(from, to, total / 2 - travelled);
    travelled += segment;
  }
  return pts.at(-1) ?? fallback;
}
