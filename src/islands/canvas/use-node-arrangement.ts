import type { Node, NodeChange } from '@xyflow/react';
import { applyNodeChanges } from '@xyflow/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PersonNodeData } from '@/components/canvas/PersonNode';
import type { Point } from '@/lib/layout/generational';

/**
 * Who owns a card's position, and how a dragged one survives everything else changing.
 *
 * React Flow owns positions during a gesture; this holds the live array between them.
 *
 * ## Why the model cannot own them
 *
 * It used to. Every position came from a `moved` map that the layout folded in, so the graph was a
 * function of the pointer: each pointer-move recomputed the layout, rebuilt the adjacency, re-derived
 * kinship for everybody and produced fresh node objects, and the whole canvas repainted per frame.
 * That is the flicker. Now `applyNodeChanges` touches only the node that moved.
 *
 * ## Reconciled, not replaced
 *
 * When the model changes -- a rename, a new relation, a different focal person -- the incoming nodes
 * bring fresh labels and the existing positions are kept, so re-reading the tree from somebody does
 * not silently undo their arrangement. `model.nodes` does not depend on position, so this never runs
 * mid-drag.
 */

export interface NodeArrangement {
  readonly nodes: readonly Node<PersonNodeData>[];
  readonly onNodesChange: (changes: NodeChange<Node<PersonNodeData>>[]) => void;
  /**
   * Where a card that does not exist yet should appear.
   *
   * Called before the person is created, and consumed by the reconcile below. A new person only
   * exists once the model has rebuilt, so the position cannot be applied when it is chosen; holding
   * it in state instead would cost a second render and show a visible jump from the layout slot to
   * the intended spot.
   */
  readonly place: (id: string, position: Point) => void;
}

export function useNodeArrangement(
  modelNodes: readonly Node<PersonNodeData>[],
): NodeArrangement {
  const [nodes, setNodes] = useState<readonly Node<PersonNodeData>[]>(modelNodes);
  const placements = useRef(new Map<string, Point>());

  useEffect(() => {
    setNodes((current) => {
      const positions = new Map(current.map((node) => [node.id, node.position]));
      return modelNodes.map((node) => {
        const kept = positions.get(node.id) ?? placements.current.get(node.id);
        placements.current.delete(node.id);
        return kept === undefined ? node : { ...node, position: kept };
      });
    });
  }, [modelNodes]);

  const onNodesChange = useCallback(
    (changes: NodeChange<Node<PersonNodeData>>[]) =>
      setNodes((current) => applyNodeChanges(changes, [...current])),
    [],
  );

  const place = useCallback((id: string, position: Point) => {
    placements.current.set(id, position);
  }, []);

  return { nodes, onNodesChange, place };
}
