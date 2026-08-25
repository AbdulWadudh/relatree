import type { Person } from './family-data';

/**
 * Indian kinship vocabulary.
 *
 * Indian terms are descriptive rather than classificatory: there is no single word for
 * "uncle", because which uncle matters. Father's elder brother is tau and his younger
 * brother is chacha; mother's brother is mama regardless of age. So a term cannot be derived
 * from generational distance the way "first cousin once removed" can. It has to be composed
 * from the actual route, which is what `kinship.ts` walks.
 *
 * The vocabulary here is North Indian (Hindi/Urdu), the widest-understood set for a
 * pan-Indian product. Regional systems differ, notably Dravidian ones, and that is a real
 * limitation rather than an oversight: see the region note in the changelog.
 *
 * Glosses describe the route in the family's own terms, never an English equivalent. A
 * bhanja is a sister's son, not "a nephew": the audience for this product does not need its
 * own vocabulary justified against somebody else's.
 */

export interface Term {
  /** The Indian term, e.g. "Bhanja". */
  readonly term: string;
  /** Describes the route this term names, e.g. “sister’s son”. Never an English category. */
  readonly gloss: string;
}

export function term(indian: string, gloss: string): Term {
  return { term: indian, gloss };
}

/** Elder or younger changes the word in several branches, so age is part of the vocabulary. */
export function isElder(a: Person, b: Person): boolean {
  return a.born < b.born;
}

export function bySex<T>(person: Person, female: T, male: T, neutral: T): T {
  if (person.sex === 'female') return female;
  if (person.sex === 'male') return male;
  return neutral;
}

export const SELF: Term = term('Aap', 'the person you are reading from');
export const UNKNOWN: Term = term('Unknown', 'not in this tree');
export const NO_LINK: Term = term('No recorded link', 'no recorded blood link');

export const PARENT = {
  mother: term('Maa', 'mother'),
  father: term('Papa', 'father'),
} as const;

export const GRANDPARENT = {
  /** Father's parents. */
  dadi: term('Dadi', 'father’s mother'),
  dada: term('Dada', 'father’s father'),
  /** Mother's parents. */
  nani: term('Nani', 'mother’s mother'),
  nana: term('Nana', 'mother’s father'),
} as const;

export const PARENT_SIBLING = {
  tau: term('Tau', 'father’s elder brother'),
  chacha: term('Chacha', 'father’s younger brother'),
  bua: term('Bua', 'father’s sister'),
  mama: term('Mama', 'mother’s brother'),
  mausi: term('Mausi', 'mother’s sister'),
} as const;

export const PARENT_SIBLING_SPOUSE = {
  tai: term('Tai', 'tau’s wife'),
  chachi: term('Chachi', 'chacha’s wife'),
  phupha: term('Phupha', 'bua’s husband'),
  mami: term('Mami', 'mama’s wife'),
  mausa: term('Mausa', 'mausi’s husband'),
} as const;

export const SIBLING = {
  elderBrother: term('Bhaiya', 'elder brother'),
  youngerBrother: term('Bhai', 'younger brother'),
  elderSister: term('Didi', 'elder sister'),
  youngerSister: term('Behen', 'younger sister'),
  neutral: term('Bhai-behen', 'sibling'),
} as const;

export const CHILD = {
  son: term('Beta', 'son'),
  daughter: term('Beti', 'daughter'),
  neutral: term('Santaan', 'child'),
} as const;

export const SIBLING_CHILD = {
  /** A brother's children. */
  bhatija: term('Bhatija', 'brother’s son'),
  bhatiji: term('Bhatiji', 'brother’s daughter'),
  /** A sister's children, and by extension a cousin sister's. */
  bhanja: term('Bhanja', 'sister’s son'),
  bhanji: term('Bhanji', 'sister’s daughter'),
} as const;

export const GRANDCHILD = {
  pota: term('Pota', 'son’s son'),
  poti: term('Poti', 'son’s daughter'),
  nawasa: term('Nawasa', 'daughter’s son'),
  nawasi: term('Nawasi', 'daughter’s daughter'),
} as const;

export const SPOUSE = {
  husband: term('Pati', 'husband'),
  wife: term('Patni', 'wife'),
  neutral: term('Jeevansaathi', 'spouse'),
} as const;

/**
 * Cousins are named for the aunt or uncle they come through, which is why there is no plain
 * word for "cousin": a chachera bhai and a mamera bhai are different relationships.
 */
export const COUSIN_PREFIX = {
  tau: 'Tauzad',
  chacha: 'Chachera',
  bua: 'Phuphera',
  mama: 'Mamera',
  mausi: 'Mausera',
} as const;

export type CousinBranch = keyof typeof COUSIN_PREFIX;

const COUSIN_GLOSS: Record<CousinBranch, string> = {
  tau: 'father’s elder brother’s child',
  chacha: 'father’s younger brother’s child',
  bua: 'father’s sister’s child',
  mama: 'mother’s brother’s child',
  mausi: 'mother’s sister’s child',
};

/** "Mausera bhai", "Mauseri behen". The suffix agrees with the cousin's sex. */
export function cousinTerm(branch: CousinBranch, person: Person): Term {
  const stem = COUSIN_PREFIX[branch];
  const gloss = COUSIN_GLOSS[branch];
  if (person.sex === 'female') {
    return term(`${stem.replace(/a$/, 'i')} behen`, `cousin sister, ${gloss}`);
  }
  if (person.sex === 'male') return term(`${stem} bhai`, `cousin brother, ${gloss}`);
  return term(`${stem} bhai-behen`, `cousin, ${gloss}`);
}
