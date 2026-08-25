import { BaseEdge, type Edge, type EdgeProps } from '@xyflow/react';
import { isDissolved } from '@/lib/canvas/relation-kinds';
import { type RelationEdgeData, strokeStyle } from './edge-data';
import { usePartnershipPath } from './use-junction-path';

/**
 * A union line: two partners.
 *
 * Undirected — `source` and `target` are whichever way the row was stored — so nothing on it
 * suggests a direction.
 *
 * A dissolved union carries the genealogical double tick across its midpoint. That is a third
 * channel, on top of hue and dash: status is not given its own colour, because separated,
 * divorced, annulled and widowed all qualify the *same* relationship rather than naming four
 * more of them, and spending four hues on them would push an already-crowded twelve to sixteen.
 */
const TICK_HALF_LENGTH = 5;
const TICK_SEPARATION = 3;

/*
 * Upright rather than perpendicular to the stroke.
 *
 * The tangent came from a cubic this module used to be handed and can no longer be derived cheaply
 * from an orthogonal path — and it turned out not to matter: a routed partnership line is horizontal
 * across its middle almost by construction, so a vertical tick crosses it correctly, and where the
 * route does turn, two upright ticks still read as the genealogical "dissolved" mark.
 */
function dissolvedTicks(centreX: number, centreY: number) {
  return [-TICK_SEPARATION, TICK_SEPARATION].map((offset) => ({
    key: offset,
    x1: centreX + offset,
    y1: centreY - TICK_HALF_LENGTH,
    x2: centreX + offset,
    y2: centreY + TICK_HALF_LENGTH,
  }));
}

export function PartnershipEdge({ data, source, target }: EdgeProps<Edge<RelationEdgeData>>) {
  const geometry = usePartnershipPath(source, target);
  if (data === undefined || geometry === null) return null;

  const style = strokeStyle(data.kind);
  const dissolved = data.status !== undefined && isDissolved(data.status);

  return (
    <>
      <BaseEdge path={geometry.path} style={style} interactionWidth={20} />
      {dissolved
        ? dissolvedTicks(geometry.label.x, geometry.label.y).map((tick) => (
            <line
              key={tick.key}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              stroke={style.stroke}
              strokeWidth={2}
              strokeLinecap="round"
              // The stroke's own dash must not apply to a solid tick.
              strokeDasharray="none"
            />
          ))
        : null}
    </>
  );
}
