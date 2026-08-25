/**
 * The demo family behind the landing page.
 *
 * This is not the production kinship engine. That belongs in `lib/relations` and does not
 * exist yet; everything here is invented sample data for the marketing surface, kept pure
 * and self-contained so it can be deleted wholesale the day the real engine lands.
 *
 * Birth years are load-bearing, not decoration: Indian kinship distinguishes an elder
 * father's brother (tau) from a younger one (chacha), and an elder brother (bhaiya) from a
 * younger one, so the terms cannot be derived from the graph shape alone.
 */

export type Sex = 'female' | 'male' | 'unspecified';

export interface Person {
  readonly id: string;
  readonly name: string;
  readonly sex: Sex;
  readonly born: number;
  /** Absent means living. Drives the privacy act, which never publishes the living. */
  readonly died?: number;
  readonly place: string;
}

export const PEOPLE: readonly Person[] = [
  {
    id: 'kamla',
    name: 'Kamla',
    sex: 'female',
    born: 1931,
    died: 2009,
    place: 'Lucknow',
  },
  {
    id: 'hari',
    name: 'Hari',
    sex: 'male',
    born: 1928,
    died: 2001,
    place: 'Lucknow',
  },
  {
    id: 'shanti',
    name: 'Shanti',
    sex: 'female',
    born: 1935,
    died: 2016,
    place: 'Nagpur',
  },
  {
    id: 'mohan',
    name: 'Mohan',
    sex: 'male',
    born: 1930,
    died: 1998,
    place: 'Nagpur',
  },
  { id: 'rekha', name: 'Rekha', sex: 'female', born: 1957, place: 'Pune' },
  { id: 'meera', name: 'Meera', sex: 'female', born: 1961, place: 'Mumbai' },
  { id: 'arun', name: 'Arun', sex: 'male', born: 1959, place: 'Mumbai' },
  { id: 'vikram', name: 'Vikram', sex: 'male', born: 1955, place: 'Nagpur' },
  { id: 'priya', name: 'Priya', sex: 'female', born: 1984, place: 'Pune' },
  { id: 'you', name: 'You', sex: 'unspecified', born: 1990, place: 'Mumbai' },
  { id: 'rohan', name: 'Rohan', sex: 'male', born: 1987, place: 'Bengaluru' },
  { id: 'anita', name: 'Anita', sex: 'female', born: 1982, place: 'Nagpur' },
  { id: 'kabir', name: 'Kabir', sex: 'male', born: 2011, place: 'Pune' },
];

export interface ParentEdge {
  readonly parent: string;
  readonly child: string;
}

export const PARENT_EDGES: readonly ParentEdge[] = [
  { parent: 'kamla', child: 'meera' },
  { parent: 'hari', child: 'meera' },
  { parent: 'kamla', child: 'rekha' },
  { parent: 'hari', child: 'rekha' },
  { parent: 'shanti', child: 'arun' },
  { parent: 'mohan', child: 'arun' },
  { parent: 'shanti', child: 'vikram' },
  { parent: 'mohan', child: 'vikram' },
  { parent: 'meera', child: 'you' },
  { parent: 'arun', child: 'you' },
  { parent: 'meera', child: 'rohan' },
  { parent: 'arun', child: 'rohan' },
  { parent: 'rekha', child: 'priya' },
  { parent: 'vikram', child: 'anita' },
  { parent: 'priya', child: 'kabir' },
];

export const SPOUSE_EDGES: readonly (readonly [string, string])[] = [
  ['kamla', 'hari'],
  ['shanti', 'mohan'],
  ['meera', 'arun'],
];

const BY_ID = new Map(PEOPLE.map((person) => [person.id, person]));

export function personById(id: string): Person | undefined {
  return BY_ID.get(id);
}

/** Living people are never published. The landing copy states this; the data models it. */
export function isLiving(person: Person): boolean {
  return person.died === undefined;
}
