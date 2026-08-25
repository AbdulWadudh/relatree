import { type Client, LocalDate } from 'gel';
import { assertAcyclicParentage, assertBiologicalParentLimit, checkChronology } from './guards';
import type { MutationResult } from './types';
import { failed, succeeded } from './types';

/**
 * Person creation and parentage linking.
 *
 * Both run inside a transaction with the guards, because a guard that reads outside the
 * transaction that writes is a check against a graph that may already have changed.
 */

export const SEXES = ['male', 'female', 'intersex', 'unknown'] as const;
export type Sex = (typeof SEXES)[number];

export const PARENTAGE_KINDS = [
  'biological',
  'adoptive',
  'step',
  'foster',
  'guardian',
  'surrogate',
  'unknown',
] as const;
export type ParentageKind = (typeof PARENTAGE_KINDS)[number];

export function isSex(value: string): value is Sex {
  return SEXES.some((candidate) => candidate === value);
}

export function isParentageKind(value: string): value is ParentageKind {
  return PARENTAGE_KINDS.some((candidate) => candidate === value);
}

export interface PersonSummary {
  readonly id: string;
  readonly display_name: string;
  readonly given_name: string;
  readonly family_name: string | null;
}

export interface CreatePersonInput {
  readonly treeId: string;
  readonly givenName: string;
  readonly familyName?: string;
  readonly sex: Sex;
  /** ISO `YYYY-MM-DD`, or absent. Precision follows: a supplied date is `exact`. */
  readonly birthDate?: string;
  readonly birthPlace?: string;
  readonly isDeceased: boolean;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `cal::local_date` binds a `LocalDate`, never a string.
 *
 * The driver rejects `'1961-04-02'` with "a LocalDate instance was expected" — a runtime error
 * rather than a type error, because the parameter map is `Record<string, unknown>`. Every
 * date-valued parameter in this module must go through here.
 */
function toLocalDate(iso: string): LocalDate | null {
  const parts = iso.split('-').map(Number);
  const [year, month, day] = parts;
  if (year === undefined || month === undefined || day === undefined) return null;
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day))
    return null;
  return new LocalDate(year, month, day);
}

export async function createPerson(
  client: Client,
  input: CreatePersonInput,
): Promise<MutationResult<PersonSummary>> {
  const givenName = input.givenName.trim();
  if (givenName.length === 0 || givenName.length > 120) {
    return failed({
      kind: 'invalid_input',
      field: 'givenName',
      message: 'A person needs a given name of up to 120 characters.',
    });
  }
  if (
    input.birthDate !== undefined &&
    input.birthDate.length > 0 &&
    !ISO_DATE.test(input.birthDate)
  ) {
    return failed({
      kind: 'invalid_input',
      field: 'birthDate',
      message: 'Use the date picker, or leave the year blank.',
    });
  }

  const hasBirthDate = input.birthDate !== undefined && input.birthDate.length > 0;
  const birthDate =
    hasBirthDate && input.birthDate !== undefined ? toLocalDate(input.birthDate) : null;
  if (hasBirthDate && birthDate === null) {
    return failed({
      kind: 'invalid_input',
      field: 'birthDate',
      message: 'That date could not be read. Use the date picker.',
    });
  }

  try {
    const row = await client.querySingle<PersonSummary>(
      `select (
         insert Person {
           tree := assert_exists((select Tree filter .id = <uuid>$tree_id)),
           given_name := <str>$given_name,
           family_name := <optional str>$family_name,
           sex := <Sex><str>$sex,
           birth_date := <optional cal::local_date>$birth_date,
           birth_precision := <DatePrecision><str>$birth_precision,
           birth_place := <optional str>$birth_place,
           is_deceased := <bool>$is_deceased
         }
       ) { id, display_name, given_name, family_name }`,
      {
        tree_id: input.treeId,
        given_name: givenName,
        family_name: input.familyName?.trim() || null,
        sex: input.sex,
        birth_date: birthDate,
        // A supplied date is taken as exact; anything fuzzier arrives through import, which
        // carries its own precision and raw string. See SCHEMA.md §3.
        birth_precision: hasBirthDate ? 'exact' : 'unknown',
        birth_place: input.birthPlace?.trim() || null,
        is_deceased: input.isDeceased,
      },
    );
    // Empty here is the access policy declining, not a missing row.
    return row === null ? failed({ kind: 'not_authorised' }) : succeeded(row);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Person insert failed.';
    if (detail.includes('assert_exists')) return failed({ kind: 'not_found' });
    if (detail.includes('access policy')) return failed({ kind: 'not_authorised' });
    return failed({ kind: 'internal', detail });
  }
}

interface DatedRow {
  readonly birth_date: LocalDate | null;
  readonly birth_precision: string;
}

/**
 * Links `child` to `parent`, running every guard the schema cannot.
 *
 * The acyclicity walk and the biological-parent count both read the graph, so they share the
 * transaction with the update that follows them.
 */
export async function linkParent(
  client: Client,
  input: {
    readonly childId: string;
    readonly parentId: string;
    readonly parentage: ParentageKind;
  },
): Promise<MutationResult<null>> {
  try {
    return await client.transaction(async (tx) => {
      const acyclic = await assertAcyclicParentage(tx, input);
      if (!acyclic.ok) return failed<null>({ kind: 'guard_refused', reason: acyclic.reason });

      if (input.parentage === 'biological') {
        const limit = await assertBiologicalParentLimit(tx, input.childId);
        if (!limit.ok) return failed<null>({ kind: 'guard_refused', reason: limit.reason });
      }

      const dates = await tx.query<DatedRow & { readonly id: string }>(
        `select Person { id, birth_date, birth_precision }
         filter .id in array_unpack(<array<uuid>>$ids)`,
        { ids: [input.childId, input.parentId] },
      );
      const parent = dates.find((row) => row.id === input.parentId) ?? null;
      const child = dates.find((row) => row.id === input.childId) ?? null;
      if (parent === null || child === null) return failed<null>({ kind: 'not_found' });

      const updated = await tx.querySingle<{ readonly id: string }>(
        `select (
           update Person filter .id = <uuid>$child_id
           set {
             parents += (
               select detached Person { @parentage := <ParentageKind><str>$parentage }
               filter .id = <uuid>$parent_id
             )
           }
         ) { id }`,
        { child_id: input.childId, parent_id: input.parentId, parentage: input.parentage },
      );
      if (updated === null) return failed<null>({ kind: 'not_authorised' });

      return succeeded(null, checkChronology(parent, child));
    });
  } catch (error) {
    return failed({
      kind: 'internal',
      detail: error instanceof Error ? error.message : 'Parent link failed.',
    });
  }
}
