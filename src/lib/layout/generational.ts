/**
 * Deterministic generational layout.
 *
 * Pure and dependency-free: no React, no database, no rendering library. The same input always
 * produces byte-identical output, which is what lets a caller memoise on graph identity and,
 * if profiling ever demands it, move the whole thing into a worker.
 *
 * It deliberately does not use a general-purpose graph layout package. A family graph is not an
 * arbitrary graph — it is already ranked, by generation — so the hard part of force-directed or
 * hierarchical layout does not apply, and a dependency would buy nothing that this file does not
 * do in a hundred lines.
 */

export interface LayoutPerson {
  readonly id: string;
  /** Birth year. Orders people within a generation; ties fall back to id. */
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
  readonly gapX: number;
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
 * Deepest rather than shallowest, so a person whose parents sit on different ranks is drawn
 * below both of them and no parentage line ever points upwards.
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
    for (const parent of parents) {
      depth = Math.max(depth, resolve(parent, next) + 1);
    }
    generations.set(id, depth);
    return depth;
  };

  for (const person of people) resolve(person.id, new Set());
  return generations;
}

/**
 * Orders one generation.
 *
 * Birth year first, id second. The id tiebreak is what makes the result deterministic: two
 * people born in the same year must not swap places between renders, or the canvas reshuffles
 * every time anything unrelated changes.
 */
function orderRank(rank: readonly LayoutPerson[]): readonly LayoutPerson[] {
  return [...rank].sort((a, b) =>
    a.born === b.born ? a.id.localeCompare(b.id) : a.born - b.born,
  );
}

/**
 * Pulls each spouse in beside their partner.
 *
 * A single pass, and only within a generation — a partner on another rank is left where the
 * birth-year ordering put them. Couples reading as a pair is worth this much and no more;
 * chasing perfect pairing turns into crossing minimisation, which is Phase 2's problem.
 */
function pairSpouses(
  rank: readonly LayoutPerson[],
  spouseEdges: readonly LayoutSpouseEdge[],
): readonly LayoutPerson[] {
  const inRank = new Set(rank.map((person) => person.id));
  const partnerOf = new Map<string, string>();
  for (const [a, b] of spouseEdges) {
    if (!inRank.has(a) || !inRank.has(b)) continue;
    if (!partnerOf.has(a)) partnerOf.set(a, b);
    if (!partnerOf.has(b)) partnerOf.set(b, a);
  }

  const placed = new Set<string>();
  const ordered: LayoutPerson[] = [];
  for (const person of rank) {
    if (placed.has(person.id)) continue;
    ordered.push(person);
    placed.add(person.id);

    const partnerId = partnerOf.get(person.id);
    if (partnerId === undefined || placed.has(partnerId)) continue;
    const partner = rank.find((candidate) => candidate.id === partnerId);
    if (partner === undefined) continue;
    ordered.push(partner);
    placed.add(partner.id);
  }
  return ordered;
}

export function layoutGenerational(
  people: readonly LayoutPerson[],
  parentEdges: readonly LayoutParentEdge[],
  spouseEdges: readonly LayoutSpouseEdge[],
  options: LayoutOptions,
): LayoutResult {
  const generations = assignGenerations(people, parentEdges);

  const ranks = new Map<number, LayoutPerson[]>();
  for (const person of people) {
    const generation = generations.get(person.id) ?? 0;
    const rank = ranks.get(generation);
    if (rank === undefined) ranks.set(generation, [person]);
    else rank.push(person);
  }

  const stepX = options.nodeWidth + options.gapX;
  const stepY = options.nodeHeight + options.gapY;
  const widest = Math.max(...[...ranks.values()].map((rank) => rank.length), 1);

  const positions = new Map<string, Point>();
  for (const [generation, rank] of ranks) {
    const ordered = pairSpouses(orderRank(rank), spouseEdges);
    // Each rank is centred against the widest one, so the tree reads as a column.
    const offset = ((widest - ordered.length) * stepX) / 2;
    ordered.forEach((person, index) => {
      positions.set(person.id, { x: offset + index * stepX, y: generation * stepY });
    });
  }

  return {
    positions,
    generations,
    width: widest * stepX,
    height: ranks.size * stepY,
  };
}
