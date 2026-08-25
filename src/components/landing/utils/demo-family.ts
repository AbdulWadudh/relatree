import { type Adjacency, buildAdjacency, type FamilyGraph, kinship } from '@/lib/relations';
import { PARENT_EDGES, PEOPLE, SPOUSE_EDGES } from './family-data';

/**
 * The landing page's family, bound to the engine once.
 *
 * `lib/relations` takes its adjacency as an argument and has no default, because a default
 * would make this invented family the thing every other caller silently depends on. The
 * marketing surface does read exactly one fixed tree, though, so the binding lives here —
 * next to the data it binds — rather than being repeated at every call site.
 */

export const DEMO_FAMILY: FamilyGraph = {
  people: PEOPLE,
  parentEdges: PARENT_EDGES,
  spouseEdges: SPOUSE_EDGES,
};

/** Prebuilt at module load: the demo graph never changes, so neither does its index. */
export const DEMO_ADJACENCY: Adjacency = buildAdjacency(DEMO_FAMILY);

export function demoKinship(focus: string, targetId: string) {
  return kinship(focus, targetId, DEMO_ADJACENCY);
}
