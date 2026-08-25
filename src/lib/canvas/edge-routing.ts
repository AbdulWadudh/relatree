import { collectIncidences, type FanOptions, fanBearings } from './edge-fan';
import {
  type CubicBezier,
  cubicAlongBearings,
  cubicAt,
  cubicToPath,
  exitPoint,
  midpointTangent,
  type NodeBox,
  type Point,
} from './edge-geometry';

/**
 * Edge routing for a single-anchor graph.
 *
 * Every person node exposes exactly one connection point — the centre of its card — so every
 * edge touching that person, parent or child or partner alike, shares one origin coordinate.
 * Two things keep them apart: `edge-fan.ts` gives each edge its own departure bearing, and
 * `exitPoint` starts each stroke on the card's boundary along that bearing, which is also why a
 * radial anchor never paints over the card it leaves.
 *
 * Geometry, not React. Nothing here imports from `components/`, `islands/`, `lib/db`, or
 * `@xyflow/react`, and it never measures the DOM: boxes come from
 * `lib/layout/generational.ts`, which is already deterministic, so the same graph routes to
 * byte-identical path strings on the server and in the browser. That is what makes it testable
 * without rendering anything.
 *
 * ## Taken from the prior art, and not
 *
 * `react-flow-smart-edge` routes with grid-based A* over a `Uint8Array` obstacle grid, cropped
 * per edge, LRU-cached, on a Web Worker. Three of its ideas transfer and none of the machinery
 * does: *floating* endpoints derived from node geometry rather than a fixed handle (exactly the
 * single-anchor primitive needed here), `nodePadding` inflating a box before intersection (how
 * a stroke keeps clear of its own card), and `routeOnlyWhenBlocked`'s observation that most
 * edges need no search at all. With ranked generational rows and a bounded neighbourhood there
 * is no obstacle search to run — a fanned cubic is the answer directly — so A*, the worker and
 * the cache would be cost without benefit. React Flow's own edge-routing example delegates to
 * `libavoid`, but it is a Pro example whose source is not published; nothing was taken from it
 * beyond confirming that routing belongs outside the component that draws it.
 */

export interface RoutableEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

export interface RoutingOptions extends FanOptions {
  /** Gap between a card's edge and the point a stroke starts at. */
  readonly clearance: number;
  /** Control-point length as a fraction of the straight-line span. */
  readonly curvature: number;
  readonly minControl: number;
  readonly maxControl: number;
}

export const DEFAULT_ROUTING: RoutingOptions = {
  clearance: 8,
  /*
   * 20°. On a 176px-wide card that puts two exit points about 30px apart on the boundary, which
   * stays legible at the zoom the canvas opens at — the constraint is telling strokes apart
   * where they are closest to each other, not where they are furthest.
   */
  fanStep: (20 * Math.PI) / 180,
  /*
   * 130°. Holds the step at its full 20° for clusters up to eight, and bounds how far any one
   * edge can be turned from the direction it actually points — which is what stops a fanned
   * stroke from having to wrap back around the card it just left.
   */
  maxClusterSpread: (130 * Math.PI) / 180,
  curvature: 0.32,
  minControl: 28,
  maxControl: 150,
};

export interface RoutedEdge {
  readonly id: string;
  /** An SVG path string, ready for `<BaseEdge path=…>`. */
  readonly path: string;
  readonly sourcePoint: Point;
  readonly targetPoint: Point;
  readonly sourceBearing: number;
  readonly targetBearing: number;
  /** Curve midpoint and its tangent, so a status marker can sit square across the stroke. */
  readonly labelPoint: Point;
  readonly labelTangent: number;
}

/**
 * Routes every edge over a set of node boxes.
 *
 * Edges naming a node outside `boxes`, and self-edges, are absent from the result rather than
 * routed to a guess — see `collectIncidences` for why each case is ordinary rather than an
 * error. A caller should treat a missing id as "not drawable here".
 */
export function routeEdges(
  boxes: ReadonlyMap<string, NodeBox>,
  edges: readonly RoutableEdge[],
  options: RoutingOptions = DEFAULT_ROUTING,
): ReadonlyMap<string, RoutedEdge> {
  const bearings = new Map<string, number>();
  for (const [nodeId, incidences] of collectIncidences(boxes, edges)) {
    for (const [edgeId, bearing] of fanBearings(incidences, options)) {
      bearings.set(`${nodeId}|${edgeId}`, bearing);
    }
  }

  const routed = new Map<string, RoutedEdge>();
  for (const edge of edges) {
    const sourceBox = boxes.get(edge.source);
    const targetBox = boxes.get(edge.target);
    if (sourceBox === undefined || targetBox === undefined) continue;

    const sourceBearing = bearings.get(`${edge.source}|${edge.id}`);
    const targetBearing = bearings.get(`${edge.target}|${edge.id}`);
    if (sourceBearing === undefined || targetBearing === undefined) continue;

    const sourcePoint = exitPoint(sourceBox, sourceBearing, options.clearance);
    const targetPoint = exitPoint(targetBox, targetBearing, options.clearance);
    const curve: CubicBezier = cubicAlongBearings(
      sourcePoint,
      sourceBearing,
      targetPoint,
      targetBearing,
      options.curvature,
      options.minControl,
      options.maxControl,
    );

    routed.set(edge.id, {
      id: edge.id,
      path: cubicToPath(curve),
      sourcePoint,
      targetPoint,
      sourceBearing,
      targetBearing,
      labelPoint: cubicAt(curve, 0.5),
      labelTangent: midpointTangent(curve),
    });
  }

  return routed;
}

/** Adapts `layoutGenerational`'s positions, which are top-start corners, to routable boxes. */
export function boxesFromLayout(
  positions: ReadonlyMap<string, Point>,
  width: number,
  height: number,
): ReadonlyMap<string, NodeBox> {
  return new Map(
    [...positions].map(([id, position]) => [
      id,
      { id, x: position.x, y: position.y, width, height },
    ]),
  );
}
