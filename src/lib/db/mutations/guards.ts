import type { Executor, LocalDate } from 'gel';

/**
 * The graph invariants the database cannot hold.
 *
 * Gel 7 rejects both of these as constraints — `count()` and `in` are SET OF operators and are
 * illegal in a constraint expression, and moving the parentage rule onto the link fails too
 * because constraints reject `__source__`. SCHEMA.md §9 records the compiler errors verbatim.
 * They therefore live here, and every caller must run them **inside the same transaction as
 * the write**, or the check and the write can interleave with another writer.
 */

export type GuardResult =
  | { readonly ok: true; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly reason: string };

export function passed(warnings: readonly string[] = []): GuardResult {
  return { ok: true, warnings };
}

export function refused(reason: string): GuardResult {
  return { ok: false, reason };
}

/**
 * Depth bound for the ancestry walk.
 *
 * Not a correctness limit — the rule is unbounded by design — but a stop for a graph that is
 * already cyclic when we arrive, which is the one case where the walk would not terminate.
 */
const MAX_GENERATIONS = 64;

interface ParentRow {
  readonly id: string;
  readonly parents: readonly { readonly id: string }[];
}

interface ParentageRow {
  readonly parents: readonly { readonly id: string; readonly '@parentage': string }[];
}

/** Every ancestor of `personId`, walked level by level. Cost is bounded by tree height. */
export async function ancestorsOf(
  tx: Executor,
  personId: string,
): Promise<ReadonlySet<string>> {
  const seen = new Set<string>();
  let frontier: readonly string[] = [personId];

  for (let generation = 0; generation < MAX_GENERATIONS; generation += 1) {
    if (frontier.length === 0) break;
    const rows = await tx.query<ParentRow>(
      `select Person { id, parents: { id } } filter .id in array_unpack(<array<uuid>>$ids)`,
      { ids: [...frontier] },
    );
    const next: string[] = [];
    for (const row of rows) {
      for (const parent of row.parents) {
        if (seen.has(parent.id)) continue;
        seen.add(parent.id);
        next.push(parent.id);
      }
    }
    frontier = next;
  }
  return seen;
}

/**
 * Refuses a parentage edge that would close a cycle.
 *
 * A cycle is not a merely invalid record: every traversal in the product — canvas expansion,
 * the kinship engine, the layout ranker — assumes the ancestry graph is acyclic and would loop
 * forever on one. This is the check that keeps that assumption true.
 */
export async function assertAcyclicParentage(
  tx: Executor,
  input: { readonly childId: string; readonly parentId: string },
): Promise<GuardResult> {
  if (input.childId === input.parentId) {
    return refused('A person cannot be their own parent.');
  }
  const ancestors = await ancestorsOf(tx, input.parentId);
  if (ancestors.has(input.childId)) {
    return refused('That would make the person their own ancestor.');
  }
  return passed();
}

/**
 * At most two biological parents. Other parentage kinds are deliberately unbounded — a person
 * may have any number of step, foster or guardian parents, and recording all of them is the
 * point of carrying the kind on the link.
 */
export async function assertBiologicalParentLimit(
  tx: Executor,
  childId: string,
): Promise<GuardResult> {
  /*
   * Counted here rather than in EdgeQL. A link property is only in scope while the link is
   * being traversed, so `filter @parentage = ...` is rejected both as a path filter and inside
   * a shape — verified against Gel 7, not assumed. The shape below is accepted, and a person
   * has a handful of parents at most, so counting them in TypeScript costs nothing.
   */
  const row = await tx.querySingle<ParentageRow>(
    `select Person { parents: { id, @parentage } } filter .id = <uuid>$child_id`,
    { child_id: childId },
  );
  if (row === null) return passed();
  const biological = row.parents.filter((parent) => parent['@parentage'] === 'biological');
  return biological.length >= 2
    ? refused('That person already has two biological parents.')
    : passed();
}

/**
 * A `Relationship` links at least two people.
 *
 * Confirmed unexpressible as a constraint (SCHEMA.md §9, fallback 1). Note the asymmetry with
 * deletion: a constraint would *reject* a union that drops to one partner, leaving the delete
 * to fail; the mutation layer instead prunes it, which is the repair the product wants.
 */
export function assertPartnerCount(partnerIds: readonly string[]): GuardResult {
  const distinct = new Set(partnerIds);
  return distinct.size >= 2
    ? passed()
    : refused('A relationship needs at least two distinct people.');
}

interface DatedPerson {
  readonly birth_date: LocalDate | null;
  readonly birth_precision: string;
}

/**
 * `LocalDate` throws on `<` and `>=` rather than silently coercing, so an ordinal is derived
 * instead. That is the right choice by the driver — a calendar date has no meaningful numeric
 * value — but it means every date comparison in this codebase has to be explicit.
 */
function ordinal(date: LocalDate): number {
  return date.year * 10_000 + date.month * 100 + date.day;
}

/**
 * Chronological sanity, as a **warning**.
 *
 * Never a rejection: real genealogies are full of dates that are wrong, approximate, or
 * transcribed from a headstone, and refusing them loses the record entirely. An imprecise date
 * on either side is not flagged at all, because comparing two guesses proves nothing.
 */
export function checkChronology(
  parent: DatedPerson | null,
  child: DatedPerson | null,
): readonly string[] {
  if (parent === null || child === null) return [];
  if (parent.birth_date === null || child.birth_date === null) return [];
  if (parent.birth_precision !== 'exact' || child.birth_precision !== 'exact') return [];
  return ordinal(parent.birth_date) >= ordinal(child.birth_date)
    ? ['The parent is recorded as born on or after the child. Check the dates.']
    : [];
}
