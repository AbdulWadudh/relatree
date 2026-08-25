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
  /** Diagram coordinates, in the viewBox space below — not pixels. */
  readonly x: number;
  readonly y: number;
}

export const GRAPH_VIEWBOX = { width: 1000, height: 640 } as const;

export const PEOPLE: readonly Person[] = [
  {
    id: 'kamla',
    name: 'Kamla',
    sex: 'female',
    born: 1931,
    died: 2009,
    place: 'Lucknow',
    x: 150,
    y: 70,
  },
  {
    id: 'hari',
    name: 'Hari',
    sex: 'male',
    born: 1928,
    died: 2001,
    place: 'Lucknow',
    x: 300,
    y: 70,
  },
  {
    id: 'shanti',
    name: 'Shanti',
    sex: 'female',
    born: 1935,
    died: 2016,
    place: 'Nagpur',
    x: 700,
    y: 70,
  },
  {
    id: 'mohan',
    name: 'Mohan',
    sex: 'male',
    born: 1930,
    died: 1998,
    place: 'Nagpur',
    x: 850,
    y: 70,
  },
  { id: 'rekha', name: 'Rekha', sex: 'female', born: 1957, place: 'Pune', x: 140, y: 230 },
  { id: 'meera', name: 'Meera', sex: 'female', born: 1961, place: 'Mumbai', x: 380, y: 230 },
  { id: 'arun', name: 'Arun', sex: 'male', born: 1959, place: 'Mumbai', x: 560, y: 230 },
  { id: 'vikram', name: 'Vikram', sex: 'male', born: 1955, place: 'Nagpur', x: 830, y: 230 },
  { id: 'priya', name: 'Priya', sex: 'female', born: 1984, place: 'Pune', x: 120, y: 400 },
  { id: 'you', name: 'You', sex: 'unspecified', born: 1990, place: 'Mumbai', x: 400, y: 400 },
  { id: 'rohan', name: 'Rohan', sex: 'male', born: 1987, place: 'Bengaluru', x: 545, y: 400 },
  { id: 'anita', name: 'Anita', sex: 'female', born: 1982, place: 'Nagpur', x: 830, y: 400 },
  { id: 'kabir', name: 'Kabir', sex: 'male', born: 2011, place: 'Pune', x: 120, y: 560 },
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

/**
 * Which people exist at each act. The graph grows as the page is read, which is the whole
 * of the interview's "one person, two, a branch, a tree" spine.
 */
export const GROWTH_STAGES: readonly (readonly string[])[] = [
  ['you'],
  ['you', 'meera'],
  ['you', 'meera', 'arun', 'rohan', 'kamla', 'hari'],
  PEOPLE.map((person) => person.id),
];

const BY_ID = new Map(PEOPLE.map((person) => [person.id, person]));

export function personById(id: string): Person | undefined {
  return BY_ID.get(id);
}

/** Living people are never published. The landing copy states this; the data models it. */
export function isLiving(person: Person): boolean {
  return person.died === undefined;
}
