/**
 * The shapes the kinship engine walks over.
 *
 * They live here rather than beside any particular dataset because the engine has to run
 * against three unrelated sources — the marketing surface's invented family, a tree loaded
 * from Gel, and a `DraftTree` awaiting confirmation — and none of those may become the one
 * the others import from.
 *
 * `born` is a year, not a date. Indian kinship distinguishes a father's elder brother (tau)
 * from his younger one (chacha), so relative age is load-bearing vocabulary rather than
 * display detail; a year is the coarsest thing that still decides those terms, and it is what
 * a fuzzy genealogical date reliably reduces to.
 */

export type Sex = 'female' | 'male' | 'unspecified';

export interface Person {
  readonly id: string;
  readonly name: string;
  readonly sex: Sex;
  readonly born: number;
  /** Absent means living. Drives the privacy rules, which never publish the living. */
  readonly died?: number;
  readonly place: string;
}

/** Directed: parentage is the one edge kind with an inherent direction. */
export interface ParentEdge {
  readonly parent: string;
  readonly child: string;
}

/** Undirected, so the pair is stored once and indexed both ways by `buildAdjacency`. */
export type SpouseEdge = readonly [string, string];
