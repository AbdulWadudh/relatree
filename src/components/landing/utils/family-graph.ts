import {
  PARENT_EDGES,
  type ParentEdge,
  PEOPLE,
  type Person,
  SPOUSE_EDGES,
} from './family-data';

/**
 * The graph the kinship engine walks, and the walk itself.
 *
 * Split out of `kinship.ts` and **parameterised**. It used to derive one fixed adjacency from
 * the demo family at module load, which is fine for a page that only ever reads one tree and
 * useless the moment somebody can add a person: the sandbox needs the same engine over a graph
 * that changes as they type.
 *
 * Nothing here knows any vocabulary. It answers "what is the route between these two people",
 * and `kinship.ts` answers "what is that route called".
 */

export type StepKind = 'parent' | 'child' | 'sibling' | 'spouse';

export interface FamilyGraph {
  readonly people: readonly Person[];
  readonly parentEdges: readonly ParentEdge[];
  readonly spouseEdges: readonly (readonly [string, string])[];
}

type Edges = ReadonlyMap<string, readonly string[]>;

export interface Adjacency {
  readonly parents: Edges;
  readonly children: Edges;
  readonly spouses: Edges;
  readonly siblings: Edges;
  readonly byId: ReadonlyMap<string, Person>;
}

export interface Step {
  readonly kind: StepKind;
  readonly person: Person;
  readonly from: Person;
}

function index(pairs: readonly (readonly [string, string])[]): Edges {
  const out = new Map<string, string[]>();
  for (const [from, to] of pairs) {
    const existing = out.get(from);
    if (existing === undefined) out.set(from, [to]);
    else existing.push(to);
  }
  return out;
}

export function buildAdjacency(graph: FamilyGraph): Adjacency {
  const parents = index(graph.parentEdges.map((edge) => [edge.child, edge.parent] as const));
  const children = index(graph.parentEdges.map((edge) => [edge.parent, edge.child] as const));
  const spouses = index(
    graph.spouseEdges.flatMap(([a, b]) => [[a, b] as const, [b, a] as const]),
  );

  /* Siblings are derived, never stored: two people sharing at least one parent. */
  const siblings = new Map<string, readonly string[]>();
  for (const person of graph.people) {
    const mine = parents.get(person.id) ?? [];
    const found = graph.people
      .filter(
        (other) =>
          other.id !== person.id &&
          (parents.get(other.id) ?? []).some((parent) => mine.includes(parent)),
      )
      .map((other) => other.id);
    if (found.length > 0) siblings.set(person.id, found);
  }

  return {
    parents,
    children,
    spouses,
    siblings,
    byId: new Map(graph.people.map((person) => [person.id, person])),
  };
}

function neighbours(adjacency: Adjacency, id: string): readonly string[] {
  return [
    ...(adjacency.parents.get(id) ?? []),
    ...(adjacency.siblings.get(id) ?? []),
    ...(adjacency.children.get(id) ?? []),
    ...(adjacency.spouses.get(id) ?? []),
  ];
}

function stepKind(adjacency: Adjacency, from: string, to: string): StepKind | undefined {
  if ((adjacency.parents.get(from) ?? []).includes(to)) return 'parent';
  if ((adjacency.children.get(from) ?? []).includes(to)) return 'child';
  if ((adjacency.siblings.get(from) ?? []).includes(to)) return 'sibling';
  if ((adjacency.spouses.get(from) ?? []).includes(to)) return 'spouse';
  return undefined;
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

/** Breadth-first, so the first route found is a shortest one. */
export function shortestRoute(
  adjacency: Adjacency,
  focus: string,
  target: string,
): readonly string[] | null {
  if (focus === target) return [focus];
  const cameFrom = new Map<string, string>([[focus, focus]]);
  let frontier: readonly string[] = [focus];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const current of frontier) {
      for (const neighbour of neighbours(adjacency, current)) {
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

export function stepsFor(
  adjacency: Adjacency,
  route: readonly string[],
): readonly Step[] | null {
  const steps: Step[] = [];
  for (let i = 1; i < route.length; i += 1) {
    const fromId = route[i - 1];
    const toId = route[i];
    if (fromId === undefined || toId === undefined) return null;
    const kind = stepKind(adjacency, fromId, toId);
    const person = adjacency.byId.get(toId);
    const from = adjacency.byId.get(fromId);
    if (kind === undefined || person === undefined || from === undefined) return null;
    steps.push({ kind, person, from });
  }
  return steps;
}

/** The invented family behind the landing page, prebuilt because it never changes. */
export const DEMO_FAMILY: FamilyGraph = {
  people: PEOPLE,
  parentEdges: PARENT_EDGES,
  spouseEdges: SPOUSE_EDGES,
};

export const DEMO_ADJACENCY: Adjacency = buildAdjacency(DEMO_FAMILY);
