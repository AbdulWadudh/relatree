import { type InternalNode, type Node, useInternalNode } from '@xyflow/react';
import { useMemo } from 'react';
import {
  type Box,
  descentPoints,
  midpointOf,
  orthogonalPath,
  type Point,
  partnershipPoints,
} from '@/lib/canvas/junction-path';
import { CARD_SIZE } from '../types';

/**
 * Binds `lib/canvas/junction-path` to React Flow's node store.
 *
 * The geometry itself is pure and lives under `lib/`; this is the only part that knows about the
 * canvas library, and all it does is read two boxes and hand them over.
 *
 * ## Why `useInternalNode` and not `useNodes`
 *
 * `useNodes()` returns the whole array, so every edge re-renders whenever any node moves — for a
 * neighbourhood of thirteen people and twenty-one edges, that is the entire canvas repainting on
 * every pointer-move, which is exactly the flicker this canvas had. `useInternalNode(id)` subscribes
 * to one node, so dragging a card re-renders only the edges attached to it.
 *
 * It also reads `internals.positionAbsolute` rather than `node.position`. During a drag those differ:
 * the absolute position is the live one React Flow is updating, which is what makes the line follow
 * the pointer instead of lagging a frame behind it.
 */

function boxOf(node: InternalNode<Node> | undefined): Box | null {
  if (node === undefined) return null;
  const position = node.internals.positionAbsolute;
  return {
    x: position.x,
    y: position.y,
    /*
     * The known card size stands in for the frames before React Flow has measured the DOM. Measuring
     * happens after the first paint, so without a fallback every edge would compute against a
     * zero-sized box and flash in from the origin.
     */
    width: node.measured.width ?? CARD_SIZE.width,
    height: node.measured.height ?? CARD_SIZE.height,
  };
}

export interface EdgeGeometry {
  readonly path: string;
  /** Midpoint along the figure, for a tick or a label. */
  readonly label: Point;
}

function geometryOf(points: readonly Point[]): EdgeGeometry {
  return { path: orthogonalPath(points), label: midpointOf(points) };
}

/**
 * @param busIndex   Which parent of this child this is; see `descentPoints`.
 * @param coParentId The child's other parent when the two are partners, so the couple drops once.
 *                   An empty string when there is none: `useInternalNode` must be called
 *                   unconditionally, and it returns undefined for an id that is not on the canvas.
 */
export function useDescentPath(
  parentId: string,
  childId: string,
  busIndex: number,
  coParentId: string,
): EdgeGeometry | null {
  const parent = useInternalNode(parentId);
  const child = useInternalNode(childId);
  const coParent = useInternalNode(coParentId);

  return useMemo(() => {
    const from = boxOf(parent);
    const to = boxOf(child);
    if (from === null || to === null) return null;
    const other = boxOf(coParent);
    return geometryOf(
      other === null
        ? descentPoints(from, to, busIndex)
        : descentPoints(from, to, busIndex, other),
    );
  }, [parent, child, coParent, busIndex]);
}

export function usePartnershipPath(aId: string, bId: string): EdgeGeometry | null {
  const a = useInternalNode(aId);
  const b = useInternalNode(bId);

  return useMemo(() => {
    const from = boxOf(a);
    const to = boxOf(b);
    if (from === null || to === null) return null;
    return geometryOf(partnershipPoints(from, to));
  }, [a, b]);
}
