import { type Adjacency, type StepKind, shortestRoute, stepsFor } from './graph';

/**
 * The broad kind of relationship a route describes, independent of vocabulary.
 *
 * `kinship.ts` answers "what is this called" and gets back a word — *Nana*, *Mausi*, *Bhanja*.
 * This answers the coarser question "what sort of relative is this", which is what a reader
 * actually groups by when scanning a tree: grandparents together, cousins together. The two are
 * deliberately separate, because the category is language-independent and the term is not —
 * *Tau* and *Chacha* are different words for one category, and the category is what a colour
 * should encode.
 *
 * Pure, like the rest of `lib/relations`.
 */

export const KINSHIP_CATEGORIES = [
  'self',
  'partner',
  'parent',
  'child',
  'sibling',
  'grandparent',
  'grandchild',
  'parent-sibling',
  'sibling-child',
  'cousin',
  'distant',
] as const;

export type KinshipCategory = (typeof KINSHIP_CATEGORIES)[number];

/**
 * Categories keyed by the exact step sequence that produces them.
 *
 * The same transcription-of-a-route approach `kinship.ts` uses, and for the same reason: Indian
 * kinship names the route rather than the generational distance, so a route is the honest key.
 * Anything not listed is `distant` — an real relationship this categorisation has no group for,
 * which is a better answer than forcing it into the nearest one.
 */
const BY_ROUTE: Readonly<Record<string, KinshipCategory>> = {
  spouse: 'partner',
  parent: 'parent',
  child: 'child',
  sibling: 'sibling',
  'parent.parent': 'grandparent',
  'child.child': 'grandchild',
  'parent.sibling': 'parent-sibling',
  'parent.sibling.spouse': 'parent-sibling',
  'sibling.child': 'sibling-child',
  'parent.sibling.child': 'cousin',
  'parent.sibling.child.child': 'sibling-child',
  'sibling.spouse': 'sibling',
  'spouse.parent': 'parent',
  'spouse.sibling': 'sibling',
};

export function categoryForSteps(kinds: readonly StepKind[]): KinshipCategory {
  if (kinds.length === 0) return 'self';
  return BY_ROUTE[kinds.join('.')] ?? 'distant';
}

/**
 * How `target` relates to `focus`, as a category.
 *
 * Returns `distant` for someone with no recorded route, which reads correctly: they are in the
 * tree and not reachable from here, which is exactly what an unrelated in-law looks like before
 * the connecting marriage is recorded.
 */
export function kinshipCategory(
  focus: string,
  targetId: string,
  adjacency: Adjacency,
): KinshipCategory {
  if (focus === targetId) return 'self';
  const route = shortestRoute(adjacency, focus, targetId);
  if (route === null) return 'distant';
  const steps = stepsFor(adjacency, route);
  if (steps === null) return 'distant';
  return categoryForSteps(steps.map((step) => step.kind));
}

/**
 * Which side of the family a person sits on, relative to the focus.
 *
 * The first ascending step decides it, which is the same rule `kinship.ts` uses to pick between
 * a paternal *Dada* and a maternal *Nana*. Someone reached without going up at all is on the
 * focus's own line; a partner reached directly is `partner`.
 */
export type FamilySide = 'own' | 'partner' | 'maternal' | 'paternal' | 'unplaced';

export function familySide(focus: string, targetId: string, adjacency: Adjacency): FamilySide {
  if (focus === targetId) return 'own';
  const route = shortestRoute(adjacency, focus, targetId);
  if (route === null) return 'unplaced';
  const steps = stepsFor(adjacency, route);
  if (steps === null || steps.length === 0) return 'own';

  const first = steps[0];
  if (first === undefined) return 'own';
  if (first.kind === 'spouse') return 'partner';
  // Descending or sideways from the focus: still the focus's own line, not a branch.
  if (first.kind !== 'parent') return 'own';
  if (first.person.sex === 'female') return 'maternal';
  if (first.person.sex === 'male') return 'paternal';
  return 'unplaced';
}
