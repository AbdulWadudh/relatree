import type { RelationKind, RelationshipStatus } from '@/lib/canvas/relation-kinds';
import type { Person } from '@/lib/relations';

/**
 * A person as the canvas needs them: the kinship engine's `Person` plus what a card draws.
 *
 * `photoUrl` is deliberately not on `Person`. `lib/relations` answers what two people call each
 * other and a photograph has nothing to do with that, so putting it there would drag display
 * data through the one module that is meant to stay pure. `Person.photo` is a real `MediaAsset`
 * link in the schema; this is where that will resolve to a URL.
 */
export interface CanvasPerson extends Person {
  readonly photoUrl?: string;
}

/**
 * The canvas island's contract.
 *
 * Plain and serializable throughout — strings, numbers, arrays, no functions, no `Date`, no
 * class instances (ARCHITECTURE.md §3). This is the shape `fetchNeighbourhood` will eventually
 * fill; it is written as the real contract now so that landing the read path is a change of
 * data source rather than a change of interface.
 */

export interface CanvasRelation {
  readonly id: string;
  /** Parentage: the parent. Partnership: either partner — the edge is undirected. */
  readonly source: string;
  /** Parentage: the child. */
  readonly target: string;
  readonly kind: RelationKind;
  /** Partnership only. A dissolved union is marked, not recoloured. */
  readonly status?: RelationshipStatus;
}

export interface CanvasSeed {
  readonly treeId: string;
  readonly treeName: string;
  /** The person the tree is read from. Every relation label is relative to them. */
  readonly focusId: string;
  readonly people: readonly CanvasPerson[];
  readonly relations: readonly CanvasRelation[];
  /**
   * The year the server rendered in, so every age is computed from one agreed instant.
   *
   * Reading a clock inside the island would let the server say 34 and the client 35 across a
   * year boundary — a hydration mismatch that shows up on exactly one day a year.
   */
  readonly referenceYear: number;
  /** True while the seed is the built-in sample rather than a tree loaded from the database. */
  readonly isSample: boolean;
}

/**
 * The relation kinds actually present in a seed, deduplicated.
 *
 * Computed on the server so the legend can be an SSR component. The island derives the same set
 * from the same data, which is why this is a shared pure function rather than something the
 * island reports back across a boundary it has no way to talk across.
 */
export function presentKinds(seed: CanvasSeed): readonly RelationKind[] {
  return [...new Set(seed.relations.map((relation) => relation.kind))];
}

/** Matches `NODE_SIZE` in the canvas island, and is what the router measures against. */
export const CARD_SIZE = { width: 176, height: 96 } as const;
