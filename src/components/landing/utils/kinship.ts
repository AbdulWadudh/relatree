import type { Person } from './family-data';
import {
  type Adjacency,
  DEMO_ADJACENCY,
  type Step,
  shortestRoute,
  stepsFor,
} from './family-graph';
import {
  bySex,
  CHILD,
  type CousinBranch,
  cousinTerm,
  GRANDCHILD,
  GRANDPARENT,
  isElder,
  NO_LINK,
  PARENT,
  PARENT_SIBLING,
  PARENT_SIBLING_SPOUSE,
  SELF,
  SIBLING,
  SIBLING_CHILD,
  SPOUSE,
  type Term,
  term,
  UNKNOWN,
} from './kinship-terms';

export interface Kinship {
  /** The Indian term, e.g. "Bhanja". */
  readonly label: string;
  /** Describes the route, e.g. “sister’s son”. Shown alongside the term, never instead. */
  readonly gloss: string;
  /** The hop chain as a reader would say it: ["You", "Maa", "Mausi", "Beti", "Beta"]. */
  readonly path: readonly string[];
  /** Person ids along that chain, so the diagram can light the exact route. */
  readonly via: readonly string[];
}

/** Which aunt or uncle a route passes through. Decides the cousin term and the in-law term. */
function branchFor(parent: Person, sibling: Person): CousinBranch | undefined {
  if (parent.sex === 'male') {
    if (sibling.sex === 'male') return isElder(sibling, parent) ? 'tau' : 'chacha';
    if (sibling.sex === 'female') return 'bua';
    return undefined;
  }
  if (parent.sex === 'female') {
    if (sibling.sex === 'male') return 'mama';
    if (sibling.sex === 'female') return 'mausi';
  }
  return undefined;
}

const BRANCH_TERM = {
  tau: PARENT_SIBLING.tau,
  chacha: PARENT_SIBLING.chacha,
  bua: PARENT_SIBLING.bua,
  mama: PARENT_SIBLING.mama,
  mausi: PARENT_SIBLING.mausi,
} as const;

const BRANCH_SPOUSE_TERM = {
  tau: PARENT_SIBLING_SPOUSE.tai,
  chacha: PARENT_SIBLING_SPOUSE.chachi,
  bua: PARENT_SIBLING_SPOUSE.phupha,
  mama: PARENT_SIBLING_SPOUSE.mami,
  mausi: PARENT_SIBLING_SPOUSE.mausa,
} as const;

function siblingTerm(sibling: Person, self: Person): Term {
  if (sibling.sex === 'male') {
    return isElder(sibling, self) ? SIBLING.elderBrother : SIBLING.youngerBrother;
  }
  if (sibling.sex === 'female') {
    return isElder(sibling, self) ? SIBLING.elderSister : SIBLING.youngerSister;
  }
  return SIBLING.neutral;
}

/** A sibling's or cousin-sibling's children: brother's side or sister's side. */
function niblingTerm(through: Person, child: Person): Term {
  const viaSister = through.sex === 'female';
  if (child.sex === 'female') return viaSister ? SIBLING_CHILD.bhanji : SIBLING_CHILD.bhatiji;
  if (child.sex === 'male') return viaSister ? SIBLING_CHILD.bhanja : SIBLING_CHILD.bhatija;
  return viaSister ? SIBLING_CHILD.bhanja : SIBLING_CHILD.bhatija;
}

/**
 * Composes the Indian term for a route.
 *
 * Read as a sequence of moves from the focus. Indian kinship names the *route*, not the
 * generational distance, so this is a direct transcription of how the relationship would be
 * explained out loud: "my mother's sister's daughter's son" is a bhanja, because a mausi's
 * daughter is a sister and a sister's son is a bhanja.
 */
function termForSteps(steps: readonly Step[], self: Person): Term | undefined {
  const kinds = steps.map((step) => step.kind).join('.');
  const at = (i: number) => steps[i];

  switch (kinds) {
    case 'parent': {
      const parent = at(0)?.person;
      if (parent === undefined) return undefined;
      return parent.sex === 'female' ? PARENT.mother : PARENT.father;
    }
    case 'parent.parent': {
      const parent = at(0)?.person;
      const grand = at(1)?.person;
      if (parent === undefined || grand === undefined) return undefined;
      if (parent.sex === 'male') {
        return grand.sex === 'female' ? GRANDPARENT.dadi : GRANDPARENT.dada;
      }
      return grand.sex === 'female' ? GRANDPARENT.nani : GRANDPARENT.nana;
    }
    case 'parent.sibling': {
      const parent = at(0)?.person;
      const sibling = at(1)?.person;
      if (parent === undefined || sibling === undefined) return undefined;
      const branch = branchFor(parent, sibling);
      return branch === undefined ? undefined : BRANCH_TERM[branch];
    }
    case 'parent.sibling.spouse': {
      const parent = at(0)?.person;
      const sibling = at(1)?.person;
      if (parent === undefined || sibling === undefined) return undefined;
      const branch = branchFor(parent, sibling);
      return branch === undefined ? undefined : BRANCH_SPOUSE_TERM[branch];
    }
    case 'parent.sibling.child': {
      const parent = at(0)?.person;
      const sibling = at(1)?.person;
      const cousin = at(2)?.person;
      if (parent === undefined || sibling === undefined || cousin === undefined)
        return undefined;
      const branch = branchFor(parent, sibling);
      return branch === undefined ? undefined : cousinTerm(branch, cousin);
    }
    case 'parent.sibling.child.child': {
      const cousin = at(2)?.person;
      const child = at(3)?.person;
      if (cousin === undefined || child === undefined) return undefined;
      return niblingTerm(cousin, child);
    }
    case 'sibling': {
      const sibling = at(0)?.person;
      return sibling === undefined ? undefined : siblingTerm(sibling, self);
    }
    case 'sibling.child': {
      const sibling = at(0)?.person;
      const child = at(1)?.person;
      if (sibling === undefined || child === undefined) return undefined;
      return niblingTerm(sibling, child);
    }
    case 'child': {
      const child = at(0)?.person;
      if (child === undefined) return undefined;
      return bySex(child, CHILD.daughter, CHILD.son, CHILD.neutral);
    }
    case 'child.child': {
      const child = at(0)?.person;
      const grand = at(1)?.person;
      if (child === undefined || grand === undefined) return undefined;
      if (child.sex === 'female') {
        return grand.sex === 'female' ? GRANDCHILD.nawasi : GRANDCHILD.nawasa;
      }
      return grand.sex === 'female' ? GRANDCHILD.poti : GRANDCHILD.pota;
    }
    case 'spouse': {
      const spouse = at(0)?.person;
      if (spouse === undefined) return undefined;
      return bySex(spouse, SPOUSE.wife, SPOUSE.husband, SPOUSE.neutral);
    }
    default:
      return undefined;
  }
}

/** How each hop reads out loud, so the route can be spelled out in the same vocabulary. */
function hopLabel(step: Step, self: Person): string {
  switch (step.kind) {
    case 'parent':
      return step.person.sex === 'female' ? PARENT.mother.term : PARENT.father.term;
    case 'child':
      return bySex(step.person, CHILD.daughter, CHILD.son, CHILD.neutral).term;
    case 'sibling':
      return siblingTerm(step.person, step.from.born === self.born ? self : step.from).term;
    case 'spouse':
      return bySex(step.person, SPOUSE.wife, SPOUSE.husband, SPOUSE.neutral).term;
  }
}

/**
 * How `target` is related when the tree is read from `focus`, in Indian terms.
 *
 * The same pair of people produces a different answer for every focus, which is the entire
 * point of the product.
 */
export function kinship(
  focus: string,
  targetId: string,
  adjacency: Adjacency = DEMO_ADJACENCY,
): Kinship {
  const target = adjacency.byId.get(targetId);
  const self = adjacency.byId.get(focus);
  const route = shortestRoute(adjacency, focus, targetId);
  const via = route ?? [focus];

  if (target === undefined || self === undefined) {
    return { label: UNKNOWN.term, gloss: UNKNOWN.gloss, path: [], via };
  }

  const head = focus === 'you' ? 'You' : self.name;
  if (focus === targetId) {
    return { label: SELF.term, gloss: SELF.gloss, path: [head], via };
  }

  const steps = route === null ? null : stepsFor(adjacency, route);
  if (steps === null) {
    return { label: NO_LINK.term, gloss: NO_LINK.gloss, path: [], via };
  }

  const path = [head, ...steps.map((step) => hopLabel(step, self))];
  const found = termForSteps(steps, self);
  if (found !== undefined) return { label: found.term, gloss: found.gloss, path, via };

  // A real relationship this vocabulary does not have a single word for. Say so plainly
  // rather than inventing a term: the route above still explains it exactly.
  const distant = term(
    'Related',
    `${steps.length} steps away, through ${steps[0]?.person.name ?? ''}`,
  );
  return { label: distant.term, gloss: distant.gloss, path, via };
}
