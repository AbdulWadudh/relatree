import type { Edge, Node } from '@xyflow/react';
import { useMemo } from 'react';
import { edgeTypeFor, type RelationEdgeData } from '@/components/canvas/edges';
import type { PersonNodeData } from '@/components/canvas/PersonNode';
import { CARD_SIZE, type CanvasSeed } from '@/components/canvas/types';
import { relationLabel } from '@/lib/canvas/relation-kinds';
import {
  type LayoutParentEdge,
  type LayoutSpouseEdge,
  layoutGenerational,
} from '@/lib/layout/generational';
import {
  buildAdjacency,
  describeAge,
  familySide,
  kinship,
  kinshipCategory,
} from '@/lib/relations';

/**
 * Turns a seed into React Flow's nodes and edges.
 *
 * Kept out of `FamilyCanvas` so the island stays a mount-and-wire shell. Every step is a call into a
 * pure module — layout and kinship — and this hook only memoises them and reshapes the result.
 *
 * ## It knows nothing about dragging, deliberately
 *
 * An earlier version took the user's dragged positions as an argument and folded them into the
 * layout. That made the entire graph a function of the pointer: every frame of a drag recomputed the
 * layout, rebuilt the adjacency, re-derived kinship for all thirteen people, re-routed all
 * twenty-one edges, and produced fresh node and edge objects — so React Flow re-rendered the whole
 * canvas per pointer-move and the screen visibly flickered.
 *
 * Positions during a drag belong to React Flow. This hook supplies the *opening* arrangement;
 * `FamilyCanvas` holds the live node array and mutates only the dragged node via
 * `applyNodeChanges`. Because nothing here depends on position, these memos do not recompute during
 * a gesture at all.
 */

/*
 * Two different horizontal gaps. `gapX` separates cards inside one family — a couple, or two
 * siblings — and `groupGapX` separates one family from the next. Being three times larger is what
 * makes a family read as a unit rather than as part of a continuous row.
 */
const NODE_GAPS = { gapX: 56, gapY: 120, groupGapX: 168 } as const;

/**
 * Above this many edges the descent flow stops animating. Each animated stroke costs a repaint per
 * frame, and a neighbourhood is bounded but not small.
 */
const MAX_ANIMATED_EDGES = 60;

export interface CanvasModel {
  readonly nodes: readonly Node<PersonNodeData>[];
  readonly edges: readonly Edge<RelationEdgeData>[];
}

export function useCanvasModel(
  seed: CanvasSeed,
  focusId: string,
  onOpen: (id: string) => void,
): CanvasModel {
  const graph = useMemo(() => {
    const parentEdges: LayoutParentEdge[] = [];
    const spouseEdges: LayoutSpouseEdge[] = [];
    for (const relation of seed.relations) {
      if (relation.kind.startsWith('parentage:')) {
        parentEdges.push({ parent: relation.source, child: relation.target });
      } else {
        spouseEdges.push([relation.source, relation.target]);
      }
    }
    return { people: seed.people, parentEdges, spouseEdges };
  }, [seed]);

  const adjacency = useMemo(() => buildAdjacency(graph), [graph]);

  const layout = useMemo(
    () =>
      layoutGenerational(graph.people, graph.parentEdges, graph.spouseEdges, {
        nodeWidth: CARD_SIZE.width,
        nodeHeight: CARD_SIZE.height,
        ...NODE_GAPS,
      }),
    [graph],
  );

  /*
   * How far to lift each descent bus into a child, so that lines which say the same thing draw as one.
   *
   * Keyed by relation *kind*, not by parent. Keying it by parent drew a couple as two parallel buses
   * — the "why two separate lines" complaint, and correctly so: a mother and a father who are both
   * biological parents of one child are one fact about descent drawn twice. Both edges now resolve to
   * the same bus, land on the same path, and read as the single line a family chart draws.
   *
   * Kinds that differ still separate, because then the two lines genuinely say different things: a
   * child adopted by one parent and biological to the other is two facts, and collapsing them would
   * hide one of them.
   */
  const busIndexes = useMemo(() => {
    const kindsByChild = new Map<string, Set<string>>();
    for (const relation of seed.relations) {
      if (!relation.kind.startsWith('parentage:')) continue;
      const existing = kindsByChild.get(relation.target);
      if (existing === undefined) kindsByChild.set(relation.target, new Set([relation.kind]));
      else existing.add(relation.kind);
    }

    const indexes = new Map<string, number>();
    for (const relation of seed.relations) {
      if (!relation.kind.startsWith('parentage:')) continue;
      const kinds = [...(kindsByChild.get(relation.target) ?? [])].sort();
      indexes.set(relation.id, Math.max(0, kinds.indexOf(relation.kind)));
    }
    return indexes;
  }, [seed.relations]);

  /*
   * For each parentage relation, the child's other parent when the two parents are partners.
   *
   * Also invisible to a single edge, and what lets a couple drop once from between them instead of
   * sending a separate vertical down from each card.
   */
  const coParents = useMemo(() => {
    const partnersOf = new Map<string, Set<string>>();
    for (const relation of seed.relations) {
      if (relation.kind.startsWith('parentage:')) continue;
      const forward = partnersOf.get(relation.source) ?? new Set<string>();
      forward.add(relation.target);
      partnersOf.set(relation.source, forward);
      const back = partnersOf.get(relation.target) ?? new Set<string>();
      back.add(relation.source);
      partnersOf.set(relation.target, back);
    }

    const parentsOf = new Map<string, string[]>();
    for (const relation of seed.relations) {
      if (!relation.kind.startsWith('parentage:')) continue;
      const existing = parentsOf.get(relation.target);
      if (existing === undefined) parentsOf.set(relation.target, [relation.source]);
      else existing.push(relation.source);
    }

    const out = new Map<string, string>();
    for (const relation of seed.relations) {
      if (!relation.kind.startsWith('parentage:')) continue;
      const partners = partnersOf.get(relation.source);
      if (partners === undefined) continue;
      const other = (parentsOf.get(relation.target) ?? []).find(
        (id) => id !== relation.source && partners.has(id),
      );
      if (other !== undefined) out.set(relation.id, other);
    }
    return out;
  }, [seed.relations]);

  const nodes = useMemo<readonly Node<PersonNodeData>[]>(
    () =>
      seed.people.map((person) => {
        const relation = kinship(focusId, person.id, adjacency);
        return {
          id: person.id,
          type: 'person',
          position: layout.positions.get(person.id) ?? { x: 0, y: 0 },
          data: {
            name: person.name,
            relation: relation.label,
            /*
             * Category and side are recomputed per focus, like the term is — all three are
             * statements about a *pair* rather than properties of a person, which is the point of
             * an ego-centric tree.
             */
            category: kinshipCategory(focusId, person.id, adjacency),
            side: familySide(focusId, person.id, adjacency),
            ageLabel: describeAge(person, seed.referenceYear),
            born: person.born,
            ...(person.died === undefined ? {} : { died: person.died }),
            ...(person.photoUrl === undefined ? {} : { photoUrl: person.photoUrl }),
            isFocus: person.id === focusId,
            onOpen,
          },
        };
      }),
    [seed.people, seed.referenceYear, layout, adjacency, focusId, onOpen],
  );

  const edges = useMemo<readonly Edge<RelationEdgeData>[]>(
    () =>
      seed.relations.map((relation) => {
        const from = adjacency.byId.get(relation.source)?.name ?? relation.source;
        const to = adjacency.byId.get(relation.target)?.name ?? relation.target;
        return {
          id: relation.id,
          source: relation.source,
          target: relation.target,
          type: edgeTypeFor(relation.kind),
          ariaLabel: `${relationLabel(relation.kind)}: ${from} and ${to}`,
          data: {
            kind: relation.kind,
            ...(relation.status === undefined ? {} : { status: relation.status }),
            animateFlow: seed.relations.length <= MAX_ANIMATED_EDGES,
            busIndex: busIndexes.get(relation.id) ?? 0,
            ...(coParents.get(relation.id) === undefined
              ? {}
              : { coParentId: coParents.get(relation.id) }),
          },
        };
      }),
    [seed.relations, adjacency, busIndexes, coParents],
  );

  return { nodes, edges };
}
