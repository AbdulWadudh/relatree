import { BaseEdge, type Edge, type EdgeProps } from '@xyflow/react';
import { type RelationEdgeData, strokeStyle } from './edge-data';
import { useDescentPath } from './use-junction-path';

/**
 * A descent line: parent to child.
 *
 * The path comes from `useDescentPath`: down out of the parent, along a bus shared with every other
 * line into the same child, then a short stub down. Two children of one couple therefore share one
 * bar, which is what makes a family read as a single junction. See `lib/canvas/junction-path.ts` for
 * why grid pathfinding was replaced.
 *
 * ## Direction is animated, not drawn
 *
 * The stroke carries a travelling pulse from the parent's end towards the child's, because the path
 * is always generated source-to-target and for parentage the source *is* the parent. That gives
 * descent a direction without an arrowhead on every line — an arrowhead on a graph whose vertical
 * axis already means descent is a second claim that can only disagree with the first, and at this
 * density they cluttered every card edge.
 *
 * `pathLength={100}` is what lets one keyframe serve every edge: the dash array is then in
 * hundredths of the path, so a short line and a long one animate at the same apparent speed instead
 * of the long one crawling. The keyframes and the `prefers-reduced-motion` opt-out live in
 * `style.css`, keyed off `data-edge-flow` — a keyframe cannot be an inline style.
 */
export function ParentageEdge({ data, source, target }: EdgeProps<Edge<RelationEdgeData>>) {
  const geometry = useDescentPath(source, target, data?.busIndex ?? 0, data?.coParentId ?? '');
  if (data === undefined || geometry === null) return null;

  const style = strokeStyle(data.kind);

  return (
    <>
      <BaseEdge
        path={geometry.path}
        style={style}
        /*
         * A 20px hit area around a 2.25px line. Nothing consumes the hover yet, but the width is
         * what makes an edge reachable at all on a touch screen, and it costs nothing.
         */
        interactionWidth={20}
      />
      {data.animateFlow === true ? (
        <path
          d={geometry.path}
          pathLength={100}
          data-edge-flow={true}
          fill="none"
          /*
           * Mixed towards the page background rather than the relation's own colour. The first
           * version drew the pulse in `style.stroke` — the exact colour of the line it travels
           * along, slightly thicker — which animated correctly and was invisible. A pale band on a
           * saturated line reads in light mode and a dark band on a bright line reads in dark, and
           * `var(--background)` is the one token that flips between the two by itself.
           */
          stroke={`color-mix(in oklch, ${style.stroke} 25%, var(--background))`}
          strokeWidth={style.strokeWidth + 2.25}
          strokeLinecap="round"
          // 6 units of dash in 100: one pulse per edge, with a long gap behind it.
          strokeDasharray="6 94"
          /*
           * `focusable={false}` rather than `aria-hidden`: an SVG shape can be focusable, and hiding
           * a focusable element from assistive technology strands a keyboard user on something a
           * screen reader will not describe. Nothing is lost either way — the pulse carries no
           * information the edge's `aria-label` and the layout's ranking do not.
           */
          focusable={false}
          pointerEvents="none"
        />
      ) : null}
    </>
  );
}
