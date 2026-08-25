import {
  buildRelations,
  buildUnions,
  familyKey,
  groupGeneration,
  type SiblingGroup,
} from './family-groups';
import { meanX, orderGroups, placeRow } from './row-placement';

/**
 * Deterministic family-tree layout.
 *
 * Pure and dependency-free: no React, no database, no rendering library. The same input always
 * produces byte-identical output, which is what lets a caller memoise on graph identity and, if
 * profiling ever demands it, move the whole thing into a worker.
 *
 * It deliberately does not use a general-purpose graph layout package. A family graph is already
 * ranked, by generation, so the hard part of force-directed layout does not apply — but ranking is
 * only half the problem, and getting the other half wrong is what made the first version useless.
 *
 * ## Why this is not a grid
 *
 * The first version ordered each generation by birth year and spread it evenly. Ranks were correct
 * and everything else was wrong: a couple could be three columns apart, siblings were interleaved
 * with strangers, and because nobody sat near their own parents the parentage lines crossed the
 * middle of the canvas. It rendered as a grid of cards with lines through it, which is exactly what
 * it was.
 *
 * A family tree has structure inside a generation, and this places that structure:
 *
 * 1. **Sibling groups.** Children of one couple form a contiguous run, and a married-in partner
 *    sits immediately beside their spouse. `family-groups.ts` builds these.
 * 2. **Ordered by their parents.** A generation's groups are laid out left to right in the order
 *    their parent couples appear above, so descent lines run roughly straight down and families do
 *    not interleave.
 * 3. **Separated.** The gap between two sibling groups is much larger than the gap inside one, so a
 *    family reads as a unit rather than as part of a continuous row.
 * 4. **Parents centred over children.** A bottom-up pass moves each couple to the middle of its
 *    children's span, then a left-to-right sweep restores minimum spacing without reordering
 *    anything — so no crossings are introduced while fixing the centring.
 */

export interface LayoutPerson {
  readonly id: string;
  /** Birth year. Orders people within a sibling group; ties fall back to id. */
  readonly born: number;
}

export interface LayoutParentEdge {
  readonly parent: string;
  readonly child: string;
}

export type LayoutSpouseEdge = readonly [string, string];

export interface LayoutOptions {
  readonly nodeWidth: number;
  readonly nodeHeight: number;
  /** Between two cards inside one family group — a couple, or two siblings. */
  readonly gapX: number;
  /** Between one family group and the next. Deliberately much larger than `gapX`. */
  readonly groupGapX: number;
  readonly gapY: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface LayoutResult {
  readonly positions: ReadonlyMap<string, Point>;
  /** Generation index, 0 for the eldest rank present. */
  readonly generations: ReadonlyMap<string, number>;
  readonly width: number;
  readonly height: number;
}

/** A cyclic graph would not terminate; the mutation layer's guards exist to prevent one. */
const MAX_GENERATIONS = 64;

/**
 * Generation of every person: one deeper than their deepest parent.
 *
 * Deepest rather than shallowest, so a person whose parents sit on different ranks is drawn below
 * both of them and no parentage line ever points upwards.
 */
function assignGenerations(
  people: readonly LayoutPerson[],
  parentEdges: readonly LayoutParentEdge[],
): ReadonlyMap<string, number> {
  const parentsOf = new Map<string, string[]>();
  for (const edge of parentEdges) {
    const existing = parentsOf.get(edge.child);
    if (existing === undefined) parentsOf.set(edge.child, [edge.parent]);
    else existing.push(edge.parent);
  }

  const generations = new Map<string, number>();
  const resolve = (id: string, seen: ReadonlySet<string>): number => {
    const known = generations.get(id);
    if (known !== undefined) return known;
    // A cycle, or a graph deeper than any real genealogy: stop rather than recurse forever.
    if (seen.has(id) || seen.size > MAX_GENERATIONS) return 0;

    const parents = parentsOf.get(id) ?? [];
    const next = new Set([...seen, id]);
    let depth = 0;
    for (const parent of parents) depth = Math.max(depth, resolve(parent, next) + 1);
    generations.set(id, depth);
    return depth;
  };

  for (const person of people) resolve(person.id, new Set());
  return generations;
}

export function layoutGenerational(
  people: readonly LayoutPerson[],
  parentEdges: readonly LayoutParentEdge[],
  spouseEdges: readonly LayoutSpouseEdge[],
  options: LayoutOptions,
): LayoutResult {
  const generations = assignGenerations(people, parentEdges);
  const relations = buildRelations(parentEdges, spouseEdges);
  const stepX = options.nodeWidth + options.gapX;
  const stepY = options.nodeHeight + options.gapY;
  const groupStep = options.nodeWidth + options.groupGapX;

  const ranks = new Map<number, LayoutPerson[]>();
  for (const person of people) {
    const generation = generations.get(person.id) ?? 0;
    const rank = ranks.get(generation);
    if (rank === undefined) ranks.set(generation, [person]);
    else rank.push(person);
  }
  const depths = [...ranks.keys()].sort((a, b) => a - b);

  /*
   * Pass one, top down: group each generation and lay it out in the order its parents sit above.
   * The groups are kept, because the refining sweeps below need to move whole families rather than
   * individual cards.
   */
  const positions = new Map<string, Point>();
  const groupsByDepth = new Map<number, readonly SiblingGroup[]>();
  for (const depth of depths) {
    const groups = groupGeneration(ranks.get(depth) ?? [], relations);
    groupsByDepth.set(depth, groups);
    placeRow(
      orderGroups(groups, positions),
      (group) => meanX(group.parents, positions),
      positions,
      depth * stepY,
      stepX,
      groupStep,
    );
  }

  /*
   * Pass two: alternate sweeps down and up until the tree settles.
   *
   * Downwards puts children under their parents; upwards puts parents over their children. Neither
   * alone is enough — a child centred under its parents can pull the parents off-centre from their
   * other children, and vice versa — so they are alternated. Three rounds is where the sample stops
   * moving; it is a fixed count rather than a convergence test because the sweeps can oscillate by a
   * pixel between two equally good arrangements and a loop waiting for stillness would not end.
   */
  const unions = buildUnions(parentEdges, relations);
  const childrenOfGroup = (group: SiblingGroup): readonly string[] =>
    unions
      .filter((union) => union.partners.some((id) => group.members.includes(id)))
      .flatMap((union) => union.children);

  for (let round = 0; round < 3; round += 1) {
    for (const depth of depths) {
      placeRow(
        groupsByDepth.get(depth) ?? [],
        (group) => meanX(group.parents, positions),
        positions,
        depth * stepY,
        stepX,
        groupStep,
      );
    }
    for (const depth of [...depths].reverse()) {
      placeRow(
        groupsByDepth.get(depth) ?? [],
        (group) => meanX(childrenOfGroup(group), positions),
        positions,
        depth * stepY,
        stepX,
        groupStep,
      );
    }
  }

  /* Normalise so the leftmost card sits at zero, which keeps `width` honest for `fitView`. */
  const xs = [...positions.values()].map((point) => point.x);
  const shift = xs.length === 0 ? 0 : Math.min(...xs);
  for (const [id, point] of positions) positions.set(id, { x: point.x - shift, y: point.y });

  const maxX = xs.length === 0 ? 0 : Math.max(...xs) - shift;
  return {
    positions,
    generations,
    width: maxX + options.nodeWidth,
    height: depths.length * stepY,
  };
}

export { familyKey };
