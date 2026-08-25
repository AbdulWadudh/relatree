import { anchorOf, bearingBetween, type NodeBox, normaliseAngle, TAU } from './edge-geometry';

/**
 * Departure bearings for the edges meeting at one anchor.
 *
 * This is the module that earns the single-anchor design. Because every edge at a person shares
 * one origin coordinate, their natural bearings collide constantly — a centred generational
 * layout routinely puts a person, their parent, and their grandparent in the same column, so
 * two edges want to leave at exactly the same angle — and without intervention those strokes
 * overlap into one line. Here each gets its own bearing, deterministically.
 *
 * Pure arithmetic over angles. No graph vocabulary, no rendering, no DOM.
 */

export interface FanOptions {
  /** The minimum angular separation two strokes leaving one anchor are given, in radians. */
  readonly fanStep: number;
  /** A cluster never fans wider than this; beyond it the step compresses instead. */
  readonly maxClusterSpread: number;
}

export interface Incidence {
  readonly edgeId: string;
  readonly otherId: string;
  /** The bearing straight at the other anchor, before any fanning. */
  readonly natural: number;
}

/**
 * Bearing first, edge id second.
 *
 * The id tiebreak is load-bearing rather than defensive. Exactly equal bearings are the common
 * case here, and without a stable tiebreak two strokes would swap sides whenever anything
 * unrelated re-rendered.
 */
function compareIncidence(a: Incidence, b: Incidence): number {
  if (a.natural !== b.natural) return a.natural - b.natural;
  return a.edgeId.localeCompare(b.edgeId);
}

/**
 * Rotates a sorted bearing list so it begins after the widest empty arc, unwrapping as it goes.
 *
 * Without this, a run straddling 0 — a person with two partners both placed inline-end of them —
 * reads as one edge near 0 and another near 2π, so they look maximally far apart and never get
 * fanned. Cutting the circle at its largest gap turns it into a line on which "consecutive"
 * means what it looks like. Ties take the lowest index, so the cut is deterministic.
 */
function cutAtWidestGap(sorted: readonly Incidence[]): readonly Incidence[] {
  const count = sorted.length;
  if (count < 2) return sorted;

  let cutAfter = count - 1;
  let widest = -1;
  for (let i = 0; i < count; i += 1) {
    const here = sorted[i];
    const next = sorted[(i + 1) % count];
    if (here === undefined || next === undefined) continue;
    const gap =
      i === count - 1 ? TAU - here.natural + next.natural : next.natural - here.natural;
    if (gap > widest) {
      widest = gap;
      cutAfter = i;
    }
  }

  const rotated: Incidence[] = [];
  for (let step = 0; step < count; step += 1) {
    const entry = sorted[(cutAfter + 1 + step) % count];
    if (entry === undefined) continue;
    // Unwrap: past the cut the sequence must increase monotonically to be clusterable.
    const previous = rotated[rotated.length - 1];
    let bearing = entry.natural;
    while (previous !== undefined && bearing < previous.natural) bearing += TAU;
    rotated.push({ ...entry, natural: bearing });
  }
  return rotated;
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Assigns each edge at one node its departure bearing.
 *
 * A single forward pass over the cut-and-unwrapped sequence: each bearing is pushed to at least
 * `step` past the one before it, and nothing is pushed that already has room. Then the whole run
 * is translated back so its mean matches the mean of the natural bearings.
 *
 * The pass is what makes the separation guarantee **global** rather than per-group. Grouping
 * edges into collided clusters and spreading each cluster about its own centre — the obvious
 * first approach — separates within a cluster but can push a cluster member to within less than
 * `step` of an edge that was never in it; measured on a real five-edge anchor, two strokes that
 * were never clustered ended up 17° apart under a 20° step. A monotone push has no such gap: on
 * a monotone increasing sequence, the minimum over *all* pairs is the minimum over consecutive
 * pairs, so enforcing it consecutively enforces it everywhere.
 *
 * Re-centring only happens when something actually moved, so a node whose edges already have
 * room keeps every bearing pointing exactly at its partner. A lone stroke aimed straight at its
 * target is easier to follow than one nudged for consistency's sake.
 */
export function fanBearings(
  incidences: readonly Incidence[],
  options: FanOptions,
): ReadonlyMap<string, number> {
  const ordered = cutAtWidestGap([...incidences].sort(compareIncidence));
  const assigned = new Map<string, number>();
  if (ordered.length === 0) return assigned;

  const first = ordered[0];
  if (ordered.length === 1) {
    if (first !== undefined) assigned.set(first.edgeId, normaliseAngle(first.natural));
    return assigned;
  }

  /*
   * The step compresses rather than the fan overflowing. `maxSpread / (n - 1)` bounds the total
   * arc the run can occupy, which is what keeps any one edge from being turned so far from where
   * it points that its curve would have to wrap back around the card it left.
   */
  const step = Math.min(options.fanStep, options.maxClusterSpread / (ordered.length - 1));

  const naturals = ordered.map((item) => item.natural);
  const pushed: number[] = [];
  for (const [index, natural] of naturals.entries()) {
    const previous = pushed[index - 1];
    pushed.push(previous === undefined ? natural : Math.max(natural, previous + step));
  }

  const drift = mean(pushed) - mean(naturals);
  ordered.forEach((item, index) => {
    const bearing = pushed[index];
    if (bearing === undefined) return;
    assigned.set(item.edgeId, normaliseAngle(bearing - drift));
  });

  return assigned;
}

export interface IncidentEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

/**
 * Indexes every edge by both of its endpoints, recording the bearing each end sees.
 *
 * Edges naming a node outside `boxes` are skipped: the canvas renders a bounded neighbourhood,
 * so an edge to a person who is not on screen is ordinary rather than an error. Self-edges are
 * skipped too — the mutation guards reject them, and there is no meaningful bearing to assign.
 */
export function collectIncidences(
  boxes: ReadonlyMap<string, NodeBox>,
  edges: readonly IncidentEdge[],
): ReadonlyMap<string, readonly Incidence[]> {
  const byNode = new Map<string, Incidence[]>();
  const push = (nodeId: string, incidence: Incidence) => {
    const existing = byNode.get(nodeId);
    if (existing === undefined) byNode.set(nodeId, [incidence]);
    else existing.push(incidence);
  };

  for (const edge of edges) {
    const source = boxes.get(edge.source);
    const target = boxes.get(edge.target);
    if (source === undefined || target === undefined || edge.source === edge.target) continue;

    const from = anchorOf(source);
    const to = anchorOf(target);
    /*
     * Two nodes at one coordinate have no direction between them. The layout does not produce
     * that, but a caller passing hand-built boxes can, so pick a stable opposing pair rather
     * than letting `atan2(0, 0)` hand both ends the same bearing.
     */
    push(edge.source, {
      edgeId: edge.id,
      otherId: edge.target,
      natural: bearingBetween(from, to) ?? 0,
    });
    push(edge.target, {
      edgeId: edge.id,
      otherId: edge.source,
      natural: bearingBetween(to, from) ?? Math.PI,
    });
  }

  return byNode;
}
