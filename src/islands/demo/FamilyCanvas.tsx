import {
  Background,
  Controls,
  type Edge,
  type Node,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { useEffect, useMemo, useState } from 'react';
import { PersonNode, type PersonNodeData } from '@/components/canvas/PersonNode';
import type { Person } from '@/components/landing/utils/family-data';
import type { Adjacency, FamilyGraph } from '@/components/landing/utils/family-graph';
import { kinship } from '@/components/landing/utils/kinship';
import { layoutGenerational } from '@/lib/layout/generational';

interface FamilyCanvasProps {
  readonly graph: FamilyGraph;
  readonly adjacency: Adjacency;
  readonly focusId: string;
  readonly onFocusChange: (id: string) => void;
  readonly addedIds: ReadonlySet<string>;
}

const NODE = { nodeWidth: 176, nodeHeight: 96, gapX: 44, gapY: 88 } as const;

/*
 * Declared once at module scope. React Flow warns — and re-instantiates every node — if this
 * object is a new reference on each render.
 */
const NODE_TYPES = { person: PersonNode };

function toNodes(
  people: readonly Person[],
  positions: ReadonlyMap<string, { x: number; y: number }>,
  adjacency: Adjacency,
  focusId: string,
  addedIds: ReadonlySet<string>,
): Node<PersonNodeData>[] {
  return people.map((person) => ({
    id: person.id,
    type: 'person',
    position: positions.get(person.id) ?? { x: 0, y: 0 },
    // The canvas is a reader, not an editor: dragging would imply a position worth keeping.
    draggable: false,
    data: {
      name: person.name,
      relation: kinship(focusId, person.id, adjacency).label,
      born: person.born,
      ...(person.died === undefined ? {} : { died: person.died }),
      isFocus: person.id === focusId,
      isAdded: addedIds.has(person.id),
    },
  }));
}

function toEdges(graph: FamilyGraph): Edge[] {
  const parentage: Edge[] = graph.parentEdges.map((edge) => ({
    id: `p-${edge.parent}-${edge.child}`,
    source: edge.parent,
    target: edge.child,
    type: 'smoothstep',
    style: { stroke: 'var(--muted-foreground)', strokeWidth: 1.5, opacity: 0.55 },
  }));

  const partnership: Edge[] = graph.spouseEdges.map(([a, b]) => ({
    id: `s-${a}-${b}`,
    source: a,
    target: b,
    sourceHandle: 'partner-end',
    targetHandle: 'partner-start',
    type: 'straight',
    // Dashed and undirected-looking, because a union is not a descent.
    style: { stroke: 'var(--primary)', strokeWidth: 1.5, strokeDasharray: '5 6', opacity: 0.7 },
  }));

  return [...parentage, ...partnership];
}

/**
 * The family canvas — React Flow over a deterministic generational layout.
 *
 * Rendered only after mount. React Flow measures the DOM to place its viewport, so there is
 * nothing useful for it to render on the server; the placeholder keeps the server and the first
 * client pass identical and avoids a hydration mismatch, rather than leaving one to be
 * discovered in the console.
 *
 * Positions come from `lib/layout/generational.ts` and never from React Flow: the layout is pure
 * and deterministic, so the same family always draws the same shape, and adding a person moves
 * the tree predictably instead of rearranging it.
 */
export function FamilyCanvas({
  graph,
  adjacency,
  focusId,
  onFocusChange,
  addedIds,
}: FamilyCanvasProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const layout = useMemo(
    () => layoutGenerational(graph.people, graph.parentEdges, graph.spouseEdges, NODE),
    [graph],
  );

  const nodes = useMemo(
    () => toNodes(graph.people, layout.positions, adjacency, focusId, addedIds),
    [graph.people, layout, adjacency, focusId, addedIds],
  );
  const edges = useMemo(() => toEdges(graph), [graph]);

  if (!mounted) {
    return (
      <div className="flex h-[28rem] items-center justify-center rounded-xl border border-border bg-card/40 sm:h-[34rem]">
        <p className="text-muted-foreground text-sm">Loading the canvas…</p>
      </div>
    );
  }

  return (
    <div className="h-[28rem] overflow-hidden rounded-xl border border-border bg-card/30 sm:h-[34rem]">
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodeClick={(_event, node) => onFocusChange(node.id)}
          fitView={true}
          fitViewOptions={{ padding: 0.15 }}
          minZoom={0.2}
          maxZoom={1.6}
          nodesConnectable={false}
          proOptions={{ hideAttribution: false }}
        >
          <Background gap={22} size={1} color="var(--border)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
