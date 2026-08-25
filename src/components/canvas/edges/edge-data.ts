import { cssVariableName, edgeSignature } from '@/lib/canvas/edge-palette';
import type { RelationKind, RelationshipStatus } from '@/lib/canvas/relation-kinds';

/**
 * What an edge component receives, and how it turns into SVG attributes.
 *
 * No geometry. An edge derives its own path from the two nodes it joins, because that is what lets
 * the path follow a drag: positions live in React Flow's store, and anything precomputed here would
 * be a frame stale and would rebuild every edge object to update.
 *
 * What cannot be derived from two nodes is passed down instead -- `busIndex` needs the child's full
 * parent set, which one edge cannot see.
 */

export interface RelationEdgeData extends Record<string, unknown> {
  readonly kind: RelationKind;
  readonly status?: RelationshipStatus;
  /**
   * Whether to run the descent-flow pulse. Decided per canvas, not per edge: it is a frame-budget
   * question about how many strokes are repainting, so one edge cannot answer it.
   */
  readonly animateFlow?: boolean;
  /**
   * Which parent of the child this edge comes from, in a stable order.
   *
   * Decided by the model, which is the only place that can see all of a child's parents at once. It
   * separates the two buses of a couple so both relation colours stay visible instead of one being
   * drawn exactly on top of the other.
   */
  readonly busIndex?: number;
  /**
   * The child's other parent, when the two parents are partners.
   *
   * Also invisible to a single edge, and what lets a couple share one descent instead of dropping a
   * separate vertical from each card. Absent when the second parent is not a partner of the first --
   * two unrelated people recorded as parents of one child are two separate facts and are drawn that
   * way.
   */
  readonly coParentId?: string;
}

/**
 * The stroke's appearance, as SVG properties.
 *
 * The colour is a `var()` reference and never a value read from React state. That is what makes
 * a user override a style change on one element rather than a re-render of every edge, and it is
 * what lets the server emit the generated defaults while the client changes only a custom
 * property — identical markup on both sides of hydration.
 *
 * Width and dash come from `edgeSignature`, not from here. They are the channel that carries
 * meaning when colour cannot: twelve hues at fixed lightness collapse under dichromacy, so a
 * dash pattern is the only thing distinguishing an adoptive line from a step line for those
 * readers (WCAG 1.4.1).
 */
export function strokeStyle(kind: RelationKind) {
  const { dash, width } = edgeSignature(kind);
  return {
    stroke: `var(${cssVariableName(kind)})`,
    strokeWidth: width,
    strokeDasharray: dash,
    strokeLinecap: 'round',
    fill: 'none',
  } as const;
}
