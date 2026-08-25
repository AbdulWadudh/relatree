import type { EdgeTypes } from '@xyflow/react';
import { familyOf, type RelationKind } from '@/lib/canvas/relation-kinds';
import { ParentageEdge } from './ParentageEdge';
import { PartnershipEdge } from './PartnershipEdge';

/**
 * The relation-kind → edge-component mapping.
 *
 * One component per *family*, not per kind. All seven parentage kinds draw the same shape and
 * differ only in colour and dash — both of which come from the palette, keyed by the kind — so
 * seven components would be seven copies of one. A family gets its own component when it draws
 * something structurally different, which is why partnership has one: it carries the dissolved
 * tick, and parentage has nothing equivalent.
 *
 * `EDGE_TYPES` is a module-scope constant. React Flow identifies edge types by component
 * reference, so a fresh object per render remounts every edge on the canvas.
 */

export type RelationEdgeType = 'parentage' | 'partnership';

export const EDGE_TYPES: EdgeTypes = {
  parentage: ParentageEdge,
  partnership: PartnershipEdge,
};

export function edgeTypeFor(kind: RelationKind): RelationEdgeType {
  return familyOf(kind);
}

export type { RelationEdgeData } from './edge-data';
export { strokeStyle } from './edge-data';
