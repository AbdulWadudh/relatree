import { PARENT_EDGES, SPOUSE_EDGES } from './family-data';

/** Order-independent key for an undirected edge between two people. */
export function edgeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export interface Highlight {
  readonly nodes: ReadonlySet<string>;
  readonly edges: ReadonlySet<string>;
}

export const EMPTY_HIGHLIGHT: Highlight = { nodes: new Set(), edges: new Set() };

function parentsOf(id: string): readonly string[] {
  return PARENT_EDGES.filter((edge) => edge.child === id).map((edge) => edge.parent);
}

function isParentOf(parent: string, child: string): boolean {
  return PARENT_EDGES.some((edge) => edge.parent === parent && edge.child === child);
}

function isSpouseOf(a: string, b: string): boolean {
  return SPOUSE_EDGES.some(
    ([one, two]) => (one === a && two === b) || (one === b && two === a),
  );
}

/**
 * Which nodes and drawn edges light up for a kinship route.
 *
 * A sibling hop is real to a reader but has no line on the diagram, because siblings are
 * derived from shared parents rather than stored. Lighting only the two siblings would leave
 * a visible gap in the route, so the highlight detours up through a shared parent and back.
 */
export function highlightFor(via: readonly string[]): Highlight {
  const nodes = new Set<string>(via);
  const edges = new Set<string>();

  for (let index = 1; index < via.length; index += 1) {
    const from = via[index - 1];
    const to = via[index];
    if (from === undefined || to === undefined) continue;

    if (isParentOf(from, to) || isParentOf(to, from) || isSpouseOf(from, to)) {
      edges.add(edgeKey(from, to));
      continue;
    }

    const shared = parentsOf(from).filter((parent) => parentsOf(to).includes(parent));
    const bridge = shared[0];
    if (bridge === undefined) continue;
    nodes.add(bridge);
    edges.add(edgeKey(bridge, from));
    edges.add(edgeKey(bridge, to));
  }

  return { nodes, edges };
}
