import { PARENT_EDGES, PEOPLE, SPOUSE_EDGES } from '@/components/landing/utils/family-data';
import { currentYear } from '@/lib/relations';
import type { CanvasRelation, CanvasSeed } from './types';

/**
 * A placeholder seed, so the canvas slice is reviewable before the read path exists.
 *
 * `fetchNeighbourhood` is out of scope for this slice: there is no EdgeQL that returns parentage
 * rows with their `parentage` link property, or `Relationship` rows with their kind and status,
 * and writing one here would be a second, throwaway definition of the read path. So the route
 * seeds from the family the landing page already uses, and says so on screen — `isSample` drives
 * a visible notice rather than letting anyone discover it.
 *
 * ## Why the kinds are no longer spread thin
 *
 * They used to be: eight of eighteen parentage edges carried a different kind, so every colour in
 * the palette was on screen at once. That was defensible as a fixture and indefensible as a family
 * tree — read as a chart it looked like a wiring diagram, and the one question a family tree has to
 * answer at a glance, who descends from whom, was buried under seven hues of dashed line.
 *
 * A real family is overwhelmingly biological, so this is too, with three exceptions that are worth
 * having on screen because they are the cases the palette exists for. The palette's coverage is
 * proven by `tests/lib/canvas/edge-palette.test.ts`, which measures all twelve; a fixture is the
 * wrong place to prove it, and `EdgeLegend` documents the rest.
 *
 * Deleting this file is the last step of landing the real query. Nothing else imports it.
 */

/** Keyed `parent>child`. Anything unlisted is biological, which is the honest default. */
const PARENTAGE_KIND: Readonly<Record<string, CanvasRelation['kind']>> = {
  /* Adopted by both, so the pair reads as one adoption rather than a half-recorded one. */
  'kamla>rekha': 'parentage:adoptive',
  'hari>rekha': 'parentage:adoptive',
  /* One step parent alongside one biological one: the common shape, and the one worth showing. */
  'meera>rohan': 'parentage:step',
  'vikram>anita': 'parentage:guardian',
};

const PARTNERSHIP: Readonly<
  Record<
    string,
    { kind: CanvasRelation['kind']; status: NonNullable<CanvasRelation['status']> }
  >
> = {
  'kamla+hari': { kind: 'partnership:marriage', status: 'active' },
  'shanti+mohan': { kind: 'partnership:marriage', status: 'active' },
  'meera+arun': { kind: 'partnership:marriage', status: 'divorced' },
};

/**
 * Two extra unions so the remaining partnership kinds are visible, and because a tree with no
 * unrecorded or in-progress relationships is not a realistic tree.
 */
const EXTRA_PARTNERSHIPS: readonly CanvasRelation[] = [
  {
    id: 's:rekha:vikram',
    source: 'rekha',
    target: 'vikram',
    kind: 'partnership:marriage',
    status: 'active',
  },
  {
    id: 's:anita:rohan',
    source: 'anita',
    target: 'rohan',
    kind: 'partnership:engagement',
    status: 'active',
  },
  {
    id: 's:priya:you',
    source: 'priya',
    target: 'you',
    kind: 'partnership:marriage',
    status: 'active',
  },
];

function parentageRelations(): readonly CanvasRelation[] {
  return PARENT_EDGES.map((edge) => ({
    id: `p:${edge.parent}:${edge.child}`,
    source: edge.parent,
    target: edge.child,
    kind: PARENTAGE_KIND[`${edge.parent}>${edge.child}`] ?? 'parentage:biological',
  }));
}

function partnershipRelations(): readonly CanvasRelation[] {
  return SPOUSE_EDGES.map(([a, b]) => {
    const known = PARTNERSHIP[`${a}+${b}`];
    return {
      id: `s:${a}:${b}`,
      source: a,
      target: b,
      kind: known?.kind ?? 'partnership:marriage',
      status: known?.status ?? 'active',
    };
  });
}

export function sampleNeighbourhood(treeId: string, now: Date): CanvasSeed {
  return {
    treeId,
    treeName: 'Sample family',
    focusId: 'you',
    // No `photoUrl` on anyone: there are no files behind this tree, and the card is built to
    // read as finished on initials, which is the normal state of a genealogy anyway.
    people: PEOPLE,
    relations: [...parentageRelations(), ...partnershipRelations(), ...EXTRA_PARTNERSHIPS],
    referenceYear: currentYear(now),
    isSample: true,
  };
}
