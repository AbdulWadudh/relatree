import {
  Background,
  ConnectionMode,
  Controls,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { useEffect, useMemo, useState } from 'react';
import { EDGE_TYPES } from '@/components/canvas/edges';
import { PersonNode } from '@/components/canvas/PersonNode';
import type { CanvasRelation } from '@/components/canvas/types';
import { useCanvasModel } from '@/islands/canvas/use-canvas-model';
import type { FamilyGraph } from '@/lib/relations';

interface FamilyCanvasProps {
  readonly graph: FamilyGraph;
  /** Passed in rather than read from a clock here, so an age cannot differ across hydration. */
  readonly referenceYear: number;
  readonly focusId: string;
  readonly onFocusChange: (id: string) => void;
  readonly addedIds: ReadonlySet<string>;
}

/*
 * Declared once at module scope. React Flow identifies node and edge types by component
 * reference and re-instantiates everything if either object is new on a render.
 */
const NODE_TYPES = { person: PersonNode };

/**
 * The sandbox canvas.
 *
 * Shares `PersonNode`, the edge components, the router and the palette with the product canvas
 * rather than keeping a second implementation — which is why the demo also gained the single
 * anchor, the fanned edges and the generated colours. The sandbox has no typed relations, so
 * every edge here is stated as the plainest kind its shape allows: a parent edge is biological
 * and a spouse edge is a marriage. That is an assumption about demo data, not a default anywhere
 * else; real relations arrive typed from the schema.
 */
function relationsFor(graph: FamilyGraph): readonly CanvasRelation[] {
  return [
    ...graph.parentEdges.map(
      (edge): CanvasRelation => ({
        id: `p:${edge.parent}:${edge.child}`,
        source: edge.parent,
        target: edge.child,
        kind: 'parentage:biological',
      }),
    ),
    ...graph.spouseEdges.map(
      ([a, b]): CanvasRelation => ({
        id: `s:${a}:${b}`,
        source: a,
        target: b,
        kind: 'partnership:marriage',
        status: 'active',
      }),
    ),
  ];
}

export function FamilyCanvas({
  graph,
  referenceYear,
  focusId,
  onFocusChange,
  addedIds,
}: FamilyCanvasProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const seed = useMemo(
    () => ({
      treeId: 'demo',
      treeName: 'Sample family',
      focusId,
      people: graph.people,
      relations: relationsFor(graph),
      referenceYear,
      isSample: true,
    }),
    [graph, focusId, referenceYear],
  );

  const { nodes, edges } = useCanvasModel(seed, focusId, onFocusChange);

  // "Added by you" is a sandbox-only affordance, so it is layered on rather than in the model.
  const marked = useMemo(
    () =>
      nodes.map((node) =>
        addedIds.has(node.id) ? { ...node, data: { ...node.data, isAdded: true } } : node,
      ),
    [nodes, addedIds],
  );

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
          nodes={[...marked]}
          edges={[...edges]}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          // One handle serves as both source and target only under Loose. See `PersonNode`.
          connectionMode={ConnectionMode.Loose}
          fitView={true}
          fitViewOptions={{ padding: 0.15 }}
          minZoom={0.2}
          maxZoom={1.6}
          nodesConnectable={false}
          nodesDraggable={false}
          // The card's own button is the click target and the only tab stop. See `PersonNode`.
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          proOptions={{ hideAttribution: false }}
        >
          <Background gap={22} size={1} color="var(--border)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
