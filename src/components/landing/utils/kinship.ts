import { PARENT_EDGES, PEOPLE, type Person, personById, SPOUSE_EDGES } from './family-data';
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

type StepKind = 'parent' | 'child' | 'sibling' | 'spouse';

type Adjacency = ReadonlyMap<string, readonly string[]>;

function index(pairs: readonly (readonly [string, string])[]): Adjacency {
  const out = new Map<string, string[]>();
  for (const [from, to] of pairs) {
    const existing = out.get(from);
    if (existing === undefined) out.set(from, [to]);
    else existing.push(to);
  }
  return out;
}

const PARENTS = index(PARENT_EDGES.map((edge) => [edge.child, edge.parent] as const));
const CHILDREN = index(PARENT_EDGES.map((edge) => [edge.parent, edge.child] as const));
const SPOUSES = index(SPOUSE_EDGES.flatMap(([a, b]) => [[a, b] as const, [b, a] as const]));

/** Siblings are derived, never stored: two people sharing at least one parent. */
const SIBLINGS: Adjacency = (() => {
  const out = new Map<string, readonly string[]>();
  for (const person of PEOPLE) {
    const mine = PARENTS.get(person.id) ?? [];
    const found = PEOPLE.filter(
      (other) =>
        other.id !== person.id &&
        (PARENTS.get(other.id) ?? []).some((parent) => mine.includes(parent)),
    ).map((other) => other.id);
    if (found.length > 0) out.set(person.id, found);
  }
  return out;
})();

function neighbours(id: string): readonly string[] {
  return [
    ...(PARENTS.get(id) ?? []),
    ...(SIBLINGS.get(id) ?? []),
    ...(CHILDREN.get(id) ?? []),
    ...(SPOUSES.get(id) ?? []),
  ];
}

function stepKind(from: string, to: string): StepKind | undefined {
  if ((PARENTS.get(from) ?? []).includes(to)) return 'parent';
  if ((CHILDREN.get(from) ?? []).includes(to)) return 'child';
  if ((SIBLINGS.get(from) ?? []).includes(to)) return 'sibling';
  if ((SPOUSES.get(from) ?? []).includes(to)) return 'spouse';
  return undefined;
}

function shortestRoute(focus: string, target: string): readonly string[] | null {
  if (focus === target) return [focus];
  const cameFrom = new Map<string, string>([[focus, focus]]);
  let frontier: readonly string[] = [focus];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const current of frontier) {
      for (const neighbour of neighbours(current)) {
        if (cameFrom.has(neighbour)) continue;
        cameFrom.set(neighbour, current);
        if (neighbour === target) return unwind(cameFrom, focus, target);
        next.push(neighbour);
      }
    }
    frontier = next;
  }
  return null;
}

function unwind(
  cameFrom: ReadonlyMap<string, string>,
  focus: string,
  target: string,
): readonly string[] | null {
  const route = [target];
  let cursor = target;
  while (cursor !== focus) {
    const previous = cameFrom.get(cursor);
    if (previous === undefined) return null;
    route.unshift(previous);
    cursor = previous;
  }
  return route;
}

interface Step {
  readonly kind: StepKind;
  readonly person: Person;
  readonly from: Person;
}

function stepsFor(route: readonly string[]): readonly Step[] | null {
  const steps: Step[] = [];
  for (let i = 1; i < route.length; i += 1) {
    const fromId = route[i - 1];
    const toId = route[i];
    if (fromId === undefined || toId === undefined) return null;
    const kind = stepKind(fromId, toId);
    const person = personById(toId);
    const from = personById(fromId);
    if (kind === undefined || person === undefined || from === undefined) return null;
    steps.push({ kind, person, from });
  }
  return steps;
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
export function kinship(focus: string, targetId: string): Kinship {
  const target = personById(targetId);
  const self = personById(focus);
  const route = shortestRoute(focus, targetId);
  const via = route ?? [focus];

  if (target === undefined || self === undefined) {
    return { label: UNKNOWN.term, gloss: UNKNOWN.gloss, path: [], via };
  }

  const head = focus === 'you' ? 'You' : self.name;
  if (focus === targetId) {
    return { label: SELF.term, gloss: SELF.gloss, path: [head], via };
  }

  const steps = route === null ? null : stepsFor(route);
  const path = steps === null ? [] : [head, ...steps.map((step) => hopLabel(step, self))];

  if (steps === null) {
    return { label: NO_LINK.term, gloss: NO_LINK.gloss, path: [], via };
  }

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
