import type { CanvasPerson, CanvasRelation, CanvasSeed } from '@/components/canvas/types';
import { buildAdjacency, type FamilyGraph } from '@/lib/relations';
import { familyOf, type RelationKind } from './relation-kinds';

/**
 * Edits to a canvas seed, as pure functions returning a new seed.
 *
 * No React, no DOM, no database. Every edit is `(seed, change) → seed | rejection`, which is what
 * makes the rules below testable without rendering anything and what will let the same rules run
 * server-side when `lib/db/mutations` gains a canvas write path.
 *
 * ## Nothing here persists
 *
 * These edits change the seed the island is holding and nothing else. There is no
 * `fetchNeighbourhood` yet, so there is no loaded tree to write back to, and inventing a write
 * path that bypassed `lib/db/mutations` — with `current_user_id` set, inside a transaction, with
 * the guards applied — would be the wrong thing to build. The canvas says so on screen.
 *
 * ## Why edits are rejected rather than thrown
 *
 * A rejection is a value with a reason a person can read, because every one of these is something
 * a user can legitimately try. Reparenting someone onto their own grandchild is a mistake, not an
 * exception, and the interface has to say why rather than disappear.
 */

export type EditRejection =
  | { readonly reason: 'unknown-person'; readonly message: string }
  | { readonly reason: 'self-relation'; readonly message: string }
  | { readonly reason: 'duplicate'; readonly message: string }
  | { readonly reason: 'cycle'; readonly message: string }
  | { readonly reason: 'unknown-relation'; readonly message: string };

export type EditResult =
  | { readonly ok: true; readonly seed: CanvasSeed }
  | { readonly ok: false; readonly rejection: EditRejection };

const ok = (seed: CanvasSeed): EditResult => ({ ok: true, seed });
const no = (rejection: EditRejection): EditResult => ({ ok: false, rejection });

function parentLinks(relations: readonly CanvasRelation[]) {
  const parentsOf = new Map<string, string[]>();
  for (const relation of relations) {
    if (familyOf(relation.kind) !== 'parentage') continue;
    const existing = parentsOf.get(relation.target);
    if (existing === undefined) parentsOf.set(relation.target, [relation.source]);
    else existing.push(relation.source);
  }
  return parentsOf;
}

/**
 * Would making `parent` a parent of `child` close a loop?
 *
 * Walks up from the proposed parent looking for the child, which is the same acyclicity check
 * `lib/db/mutations/guards.ts` runs inside the transaction (ARCHITECTURE.md §6.3). It is repeated
 * here rather than shared because the shapes differ — that one walks Gel links, this one walks an
 * in-memory relation list — and because the client must refuse the drag *before* it redraws, not
 * after a round trip. `seen` bounds it: a graph that is already cyclic must not hang the browser.
 */
export function wouldCreateCycle(
  relations: readonly CanvasRelation[],
  parent: string,
  child: string,
): boolean {
  if (parent === child) return true;
  const parentsOf = parentLinks(relations);
  const seen = new Set<string>();
  const stack = [parent];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || seen.has(current)) continue;
    seen.add(current);
    if (current === child) return true;
    for (const next of parentsOf.get(current) ?? []) stack.push(next);
  }
  return false;
}

/** Two relations are the same edge if they join the same pair the same way. Order-insensitive
 * for partnerships, because a union has no direction. */
function isSameEdge(a: CanvasRelation, b: CanvasRelation): boolean {
  if (a.kind !== b.kind) return false;
  if (familyOf(a.kind) === 'parentage') return a.source === b.source && a.target === b.target;
  return (
    (a.source === b.source && a.target === b.target) ||
    (a.source === b.target && a.target === b.source)
  );
}

function validateEndpoints(
  seed: CanvasSeed,
  source: string,
  target: string,
): EditRejection | null {
  if (source === target) {
    return {
      reason: 'self-relation',
      message: 'A person cannot be related to themselves.',
    };
  }
  const known = new Set(seed.people.map((person) => person.id));
  if (!known.has(source) || !known.has(target)) {
    return {
      reason: 'unknown-person',
      message: 'That person is not on the canvas.',
    };
  }
  return null;
}

export interface RelationDraft {
  readonly source: string;
  readonly target: string;
  readonly kind: RelationKind;
  readonly status?: CanvasRelation['status'];
}

/** A stable id from the pair and kind, so the same edge always gets the same id. */
function relationId(draft: RelationDraft): string {
  const prefix = familyOf(draft.kind) === 'parentage' ? 'p' : 's';
  return `${prefix}:${draft.source}:${draft.target}:${draft.kind}`;
}

export function addRelation(seed: CanvasSeed, draft: RelationDraft): EditResult {
  const bad = validateEndpoints(seed, draft.source, draft.target);
  if (bad !== null) return no(bad);

  const candidate: CanvasRelation = {
    id: relationId(draft),
    source: draft.source,
    target: draft.target,
    kind: draft.kind,
    ...(draft.status === undefined ? {} : { status: draft.status }),
  };

  if (seed.relations.some((existing) => isSameEdge(existing, candidate))) {
    return no({ reason: 'duplicate', message: 'That relationship is already recorded.' });
  }
  if (
    familyOf(draft.kind) === 'parentage' &&
    wouldCreateCycle(seed.relations, draft.source, draft.target)
  ) {
    return no({
      reason: 'cycle',
      message: 'That would make someone their own ancestor.',
    });
  }

  return ok({ ...seed, relations: [...seed.relations, candidate] });
}

export function removeRelation(seed: CanvasSeed, relationId: string): EditResult {
  if (!seed.relations.some((relation) => relation.id === relationId)) {
    return no({ reason: 'unknown-relation', message: 'That relationship is already gone.' });
  }
  return ok({
    ...seed,
    relations: seed.relations.filter((relation) => relation.id !== relationId),
  });
}

/**
 * Moves one end of an existing relation to a different person.
 *
 * Implemented as a remove plus an add so it cannot diverge from the rules either one enforces —
 * a reconnect that skipped the cycle check would be the easiest way to corrupt a tree. The
 * removal happens first so the edge being moved does not count as a duplicate of itself.
 */
export function reconnectRelation(
  seed: CanvasSeed,
  relationId: string,
  end: 'source' | 'target',
  personId: string,
): EditResult {
  const existing = seed.relations.find((relation) => relation.id === relationId);
  if (existing === undefined) {
    return no({ reason: 'unknown-relation', message: 'That relationship no longer exists.' });
  }

  const draft: RelationDraft = {
    source: end === 'source' ? personId : existing.source,
    target: end === 'target' ? personId : existing.target,
    kind: existing.kind,
    ...(existing.status === undefined ? {} : { status: existing.status }),
  };

  const without = seed.relations.filter((relation) => relation.id !== relationId);
  return addRelation({ ...seed, relations: without }, draft);
}

/**
 * Retypes an existing relationship — biological to adoptive, marriage to civil union.
 *
 * A remove plus an add, like `reconnectRelation`, so it cannot skip the duplicate or acyclicity
 * checks. Retyping across families is allowed: somebody recorded as a partner who turns out to be a
 * parent is a correction, not a new fact, and forcing a delete-then-redraw for it would lose the
 * edge's place in the graph while the user re-found both people.
 */
export function changeRelationKind(
  seed: CanvasSeed,
  relationId: string,
  kind: RelationKind,
): EditResult {
  const existing = seed.relations.find((relation) => relation.id === relationId);
  if (existing === undefined) {
    return no({ reason: 'unknown-relation', message: 'That relationship no longer exists.' });
  }
  if (existing.kind === kind) return ok(seed);

  const without = seed.relations.filter((relation) => relation.id !== relationId);
  return addRelation(
    { ...seed, relations: without },
    {
      source: existing.source,
      target: existing.target,
      kind,
      // A union carries a status and a descent line does not, so it is dropped on the way across.
      ...(familyOf(kind) === 'partnership'
        ? { status: existing.status ?? ('active' as const) }
        : {}),
    },
  );
}

export function addPerson(seed: CanvasSeed, person: CanvasPerson): EditResult {
  if (seed.people.some((existing) => existing.id === person.id)) {
    return no({ reason: 'duplicate', message: 'Someone on the canvas already has that id.' });
  }
  return ok({ ...seed, people: [...seed.people, person] });
}

/** Removing a person takes their relationships with them; a dangling edge is not a tree. */
export function removePerson(seed: CanvasSeed, personId: string): EditResult {
  if (!seed.people.some((person) => person.id === personId)) {
    return no({ reason: 'unknown-person', message: 'That person is not on the canvas.' });
  }
  return ok({
    ...seed,
    people: seed.people.filter((person) => person.id !== personId),
    relations: seed.relations.filter(
      (relation) => relation.source !== personId && relation.target !== personId,
    ),
  });
}

export function updatePerson(
  seed: CanvasSeed,
  personId: string,
  patch: Partial<Omit<CanvasPerson, 'id'>>,
): EditResult {
  if (!seed.people.some((person) => person.id === personId)) {
    return no({ reason: 'unknown-person', message: 'That person is not on the canvas.' });
  }
  return ok({
    ...seed,
    people: seed.people.map((person) =>
      person.id === personId ? { ...person, ...patch } : person,
    ),
  });
}

/** A person id derived from their name, de-duplicated. Two Anjalis is ordinary in a family. */
export function derivePersonId(name: string, taken: ReadonlySet<string>): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const stem = base.length > 0 ? base : 'person';
  if (!taken.has(stem)) return stem;
  let suffix = 2;
  while (taken.has(`${stem}-${suffix}`)) suffix += 1;
  return `${stem}-${suffix}`;
}

/** The seed as the kinship engine wants it, so a caller does not re-derive this per edit. */
export function graphOf(seed: CanvasSeed): FamilyGraph {
  const parentEdges = seed.relations
    .filter((relation) => familyOf(relation.kind) === 'parentage')
    .map((relation) => ({ parent: relation.source, child: relation.target }));
  const spouseEdges = seed.relations
    .filter((relation) => familyOf(relation.kind) === 'partnership')
    .map((relation): readonly [string, string] => [relation.source, relation.target]);
  return { people: seed.people, parentEdges, spouseEdges };
}

export function adjacencyOf(seed: CanvasSeed) {
  return buildAdjacency(graphOf(seed));
}
