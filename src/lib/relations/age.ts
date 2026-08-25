import type { Person } from './types';

/**
 * Ages, from birth years.
 *
 * ## Why the reference year is an argument
 *
 * A living person's age depends on *now*, and "now" is not the same on the server and in the
 * browser. Reading a clock inside a component means the server can render `34` and the client
 * `35` across a year boundary — a hydration mismatch React discards the tree over, and one that
 * only appears on one day of the year, which is the worst kind to debug. So the caller passes
 * the year in and the function stays pure: SSR passes the request's year, and it reaches the
 * island as an ordinary serializable prop.
 *
 * `ARCHITECTURE.md` §6.4 also has this out of the database for a related reason: a computed that
 * depends on the current time is volatile, cannot be indexed, and would be recalculated on every
 * read for every row in the neighbourhood.
 *
 * ## Why years and not dates
 *
 * `Person.born` is a year. Real genealogical dates are fuzzy — `birth_precision` in the schema
 * ranges over `about`, `before`, `between`, `estimated` — and a year is the coarsest thing that
 * survives that fuzziness intact. An age derived from it is therefore approximate by up to a
 * year, which is why `describeAge` never renders a bare number for a living person without
 * saying so.
 */

export interface Age {
  readonly years: number;
  /** True when the person has died: the age is at death and no longer changes. */
  readonly atDeath: boolean;
}

export function ageOf(person: Person, referenceYear: number): Age | null {
  const end = person.died ?? referenceYear;
  const years = end - person.born;
  // A negative age is bad data, not something to render. The caller falls back to the year.
  if (years < 0) return null;
  return { years, atDeath: person.died !== undefined };
}

/**
 * The age as a card shows it.
 *
 * A living person reads `34` — approximate to the year, and the card pairs it with the birth
 * year so nothing is hidden. Someone who has died reads `d. 2001 · 73`, because their age is a
 * fact about their life rather than a running total, and the death year is the more useful
 * number of the two.
 */
export function describeAge(person: Person, referenceYear: number): string {
  const age = ageOf(person, referenceYear);
  if (age === null) return `b. ${person.born}`;
  if (age.atDeath) return `d. ${person.died} · ${age.years}`;
  return `${age.years}`;
}

/** The year the server rendered in, to be handed to the island as a plain number. */
export function currentYear(now: Date): number {
  return now.getUTCFullYear();
}
