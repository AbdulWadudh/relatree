import type { LayoutParentEdge, LayoutPerson, LayoutSpouseEdge } from './generational';

/**
 * The grouping a family tree needs before anything can be positioned.
 *
 * A generation is not a row of unrelated people. It is a handful of *sibling groups*, each sitting
 * under one couple, with partners married in beside them. Ordering a generation by birth year and
 * spreading it evenly — which is what this layout used to do — produces a grid: correct ranks,
 * meaningless columns, and lines crossing the middle of the canvas because a person's parents are
 * three columns away. Everything here exists to give the placement pass real units to work with.
 *
 * Pure and dependency-free, like the rest of `lib/layout`.
 */

/** Sorted and joined, so two children of the same couple always land in the same group. */
export function familyKey(parents: readonly string[]): string {
  return parents.length === 0 ? '' : [...parents].sort().join('+');
}

export interface Relations {
  readonly parentsOf: ReadonlyMap<string, readonly string[]>;
  readonly childrenOf: ReadonlyMap<string, readonly string[]>;
  readonly partnersOf: ReadonlyMap<string, readonly string[]>;
}

function index(pairs: readonly (readonly [string, string])[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [from, to] of pairs) {
    const existing = out.get(from);
    if (existing === undefined) out.set(from, [to]);
    else if (!existing.includes(to)) existing.push(to);
  }
  return out;
}

export function buildRelations(
  parentEdges: readonly LayoutParentEdge[],
  spouseEdges: readonly LayoutSpouseEdge[],
): Relations {
  return {
    parentsOf: index(parentEdges.map((edge) => [edge.child, edge.parent] as const)),
    childrenOf: index(parentEdges.map((edge) => [edge.parent, edge.child] as const)),
    partnersOf: index(spouseEdges.flatMap(([a, b]) => [[a, b] as const, [b, a] as const])),
  };
}

/**
 * A run of people who must sit next to each other: full siblings, each followed by their partner.
 *
 * `key` is the parent set the siblings share, and it is what links a group to the couple above it —
 * the placement pass centres that couple over this group's span.
 */
export interface SiblingGroup {
  readonly key: string;
  readonly parents: readonly string[];
  /** In display order: siblings by birth year, each with any married-in partner beside them. */
  readonly members: readonly string[];
  /** Earliest birth year in the group. Orders groups that have no placed parents to sort by. */
  readonly earliestBorn: number;
}

/**
 * Groups one generation.
 *
 * A partner is always placed beside their spouse rather than in their own group, which is the whole
 * point: a couple is one unit and their children hang beneath both of them. That holds even when the
 * partner is somebody's child in this same generation -- see `claimedByPartner` for why their own
 * sibling run has to give them up.
 */
export function groupGeneration(
  people: readonly LayoutPerson[],
  relations: Relations,
): readonly SiblingGroup[] {
  const bornOf = new Map(people.map((person) => [person.id, person.born]));
  const inGeneration = new Set(people.map((person) => person.id));

  const byBirth = [...people].sort((a, b) =>
    a.born === b.born ? a.id.localeCompare(b.id) : a.born - b.born,
  );

  /* Which parent set each run belongs to, so `key` and `earliestBorn` are derived once at the end. */
  const parentsByRun = new Map<string[], readonly string[]>();

  /** Whether this person's parents are recorded, and so whether a run can be keyed on them. */
  const isAnchored = (id: string) => (relations.parentsOf.get(id) ?? []).length > 0;

  /* How many people in this generation share a person's parents, themselves included. */
  const siblingCount = new Map<string, number>();
  for (const person of byBirth) {
    const key = familyKey(relations.parentsOf.get(person.id) ?? []);
    if (key === '') continue;
    siblingCount.set(key, (siblingCount.get(key) ?? 0) + 1);
  }
  const siblingsOf = (id: string) =>
    siblingCount.get(familyKey(relations.parentsOf.get(id) ?? [])) ?? 0;

  /**
   * Partners who attach to a spouse's run instead of anchoring one of their own.
   *
   * Two rules fought here and the order between them is the whole design.
   *
   * *Couples must be adjacent.* The first version kept anyone with recorded parents in their own
   * sibling run, so when both spouses had parents on the chart each stayed beside their own siblings
   * and the couple was torn apart -- Meera next to Rekha, Arun next to Vikram, the two of them 808px
   * apart. Their shared children then had to reach across the whole canvas to find both parents,
   * which is what made a child look wired straight to a grandparent.
   *
   * *Siblings must stay contiguous.* Simply letting the earliest-born spouse claim the other broke
   * this instead: Rohan and You are siblings, but each was claimed by a married-in spouse, so they
   * anchored two different parentless runs and the sibling pair split.
   *
   * Both hold at once if the claim goes the right way round. An anchored spouse claims a married-in
   * one, so the run stays keyed to a real parent set and the sibling sweep can still find the rest of
   * the family. Only when both spouses are anchored does one have to give up their siblings, and then
   * the earlier-born keeps theirs.
   */
  const claimedByPartner = new Set<string>();
  for (const person of byBirth) {
    if (claimedByPartner.has(person.id)) continue;
    for (const partner of relations.partnersOf.get(person.id) ?? []) {
      if (!inGeneration.has(partner) || claimedByPartner.has(partner)) continue;
      // A married-in partner is always the one who attaches.
      if (isAnchored(partner) && !isAnchored(person.id)) continue;
      /*
       * Both anchored: the larger sibling group keeps its run. Tearing somebody out of a group of one
       * costs nothing, while splitting a pair of siblings is exactly the damage this avoids — Rohan
       * and You are brothers, and letting their one-sibling spouses claim them put them in different
       * groups and undid the whole point of grouping.
       */
      if (isAnchored(partner) && siblingsOf(partner) > siblingsOf(person.id)) continue;
      claimedByPartner.add(partner);
    }
  }

  const runs: string[][] = [];
  const placed = new Set<string>();
  /* Only sibling groups are merged, and only ever by a *real* parent set. */
  const runByFamily = new Map<string, string[]>();

  /*
   * Anchors first, then anything left over. A claimed partner is placed by whoever claimed them, and
   * `claimedByPartner` is not ordered by birth -- an anchored spouse claims a married-in one however
   * old either is -- so a single birth-ordered pass could reach the claimed person first and let them
   * anchor a parentless run, which is the split this rule exists to prevent.
   */
  const anchorOrder = [
    ...byBirth.filter((person) => !claimedByPartner.has(person.id)),
    ...byBirth.filter((person) => claimedByPartner.has(person.id)),
  ];

  for (const person of anchorOrder) {
    if (placed.has(person.id)) continue;

    const parents = relations.parentsOf.get(person.id) ?? [];
    const key = familyKey(parents);

    /*
     * Everyone with no recorded parents shares the empty key, so the empty key must never be used
     * to merge. Keying root people by it collapsed every root run into whichever was seen last and
     * silently dropped the rest from the layout — two grandparents vanished from the canvas.
     */
    const existing = key === '' ? undefined : runByFamily.get(key);
    const run = existing ?? [];

    const claim = (id: string) => {
      if (placed.has(id)) return;
      /*
       * The first sibling's partner goes on their outward side, later siblings' partners on the
       * inward one. That single asymmetry is what makes the common two-child family read correctly:
       * `[anita, rohan, you, priya]` keeps both couples adjacent *and* the two brothers next to each
       * other, where `[rohan, anita, you, priya]` puts a spouse between the siblings.
       */
      const partners = (relations.partnersOf.get(id) ?? []).filter(
        (partner) =>
          inGeneration.has(partner) && !placed.has(partner) && claimedByPartner.has(partner),
      );
      const outward = run.length === 0;

      if (outward) for (const partner of partners) run.push(partner);
      placed.add(id);
      run.push(id);
      if (!outward) for (const partner of partners) run.push(partner);
      for (const partner of partners) placed.add(partner);
    };

    claim(person.id);
    /*
     * Sweep up the remaining full siblings now rather than waiting for the outer loop, so a run
     * stays contiguous even when a partner was spliced into the middle of it.
     */
    if (key !== '') {
      for (const sibling of byBirth) {
        if (placed.has(sibling.id)) continue;
        if (familyKey(relations.parentsOf.get(sibling.id) ?? []) !== key) continue;
        claim(sibling.id);
      }
    }

    if (existing !== undefined) continue;
    if (key !== '') runByFamily.set(key, run);
    runs.push(run);
    parentsByRun.set(run, parents);
  }

  return runs.map((members) => ({
    key: familyKey(parentsByRun.get(members) ?? []),
    parents: parentsByRun.get(members) ?? [],
    members: [...members],
    earliestBorn: Math.min(...members.map((id) => bornOf.get(id) ?? Number.POSITIVE_INFINITY)),
  }));
}

/**
 * Every couple who share at least one child, plus childless partnerships.
 *
 * The placement pass centres each of these over its children. Keyed the same way as a sibling
 * group, so the two line up without a second index.
 */
export interface Union {
  readonly key: string;
  readonly partners: readonly string[];
  readonly children: readonly string[];
}

export function buildUnions(
  parentEdges: readonly LayoutParentEdge[],
  relations: Relations,
): readonly Union[] {
  const childrenByKey = new Map<string, Set<string>>();
  for (const edge of parentEdges) {
    const key = familyKey(relations.parentsOf.get(edge.child) ?? [edge.parent]);
    const existing = childrenByKey.get(key);
    if (existing === undefined) childrenByKey.set(key, new Set([edge.child]));
    else existing.add(edge.child);
  }

  return [...childrenByKey.entries()].map(([key, children]) => ({
    key,
    partners: key.split('+'),
    children: [...children],
  }));
}
