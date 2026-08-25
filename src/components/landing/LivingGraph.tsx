import { type MotionValue, motion } from 'motion/react';
import { memo, useEffect, useState } from 'react';
import { useMotionEnabled } from './hooks/use-act-progress';
import {
  GRAPH_VIEWBOX,
  GROWTH_STAGES,
  PARENT_EDGES,
  PEOPLE,
  type Person,
  personById,
  SPOUSE_EDGES,
} from './utils/family-data';
import { EMPTY_HIGHLIGHT, edgeKey, type Highlight } from './utils/graph-highlight';
import { EASE_OUT, STAGGER_SECONDS } from './utils/motion-tokens';

interface LivingGraphProps {
  /** Index into `GROWTH_STAGES`. Decides which people are drawn and lit. */
  readonly stage: number;
  readonly focusId: string;
  readonly highlight?: Highlight;
  readonly opacity: MotionValue<number>;
  /** Slow depth drift, so the world is not a flat sticker behind the type. */
  readonly scale: MotionValue<number>;
}

/** How present a drawn-but-inactive part of the graph stays. Never zero: nothing pops out. */
const RESTING = 0.18;
const DIMMED = 0.08;

/** Seconds for one edge to draw itself. */
const DRAW = 0.75;

/**
 * Parent to child, drawn as a ledger elbow rather than a curve: down, across, down. The
 * archival reference is a ruled family register, not a mind map.
 */
function parentPath(parent: Person, child: Person): string {
  const midpoint = parent.y + (child.y - parent.y) * 0.55;
  return `M ${parent.x} ${parent.y} V ${midpoint} H ${child.x} V ${child.y}`;
}

function activeAt(stage: number): ReadonlySet<string> {
  const index = Math.min(Math.max(stage, 0), GROWTH_STAGES.length - 1);
  return new Set(GROWTH_STAGES[index] ?? []);
}

/**
 * The family graph behind the page, which draws itself.
 *
 * Every edge is a `pathLength` animation: the line traces from parent to child rather than
 * fading in, so the tree is built in front of the reader instead of appearing. When a name in
 * the copy is pointed at, the route to that person is overdrawn in light and a dash runs
 * along it like a current, which is the whole signature move of the page.
 *
 * It carries no text. An earlier version rendered names into the SVG and at viewBox scale
 * they came out larger than the body copy, cutting through the headline. Every fact it used
 * to spell out is written properly in the acts, where it can be read and announced.
 */
function LivingGraphImpl({
  stage,
  focusId,
  highlight = EMPTY_HIGHLIGHT,
  opacity,
  scale,
}: LivingGraphProps) {
  const active = activeAt(stage);
  const lit = highlight.nodes.size > 0;
  const motionOn = useMotionEnabled();

  /*
   * The draw cannot be driven from `initial`, because `useMotionEnabled` is false on the
   * first render and Motion commits `initial={false}` before it ever flips. So the graph
   * renders complete, then snaps to nothing and draws itself in the next frame. The snap is
   * a single frame on a decorative layer at half opacity, which is imperceptible; the payoff
   * is that the tree is actually built in front of the reader.
   */
  const [drawn, setDrawn] = useState(true);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setDrawn(false);
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <motion.div
      aria-hidden={true}
      style={{ opacity, scale }}
      className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center"
    >
      <svg
        viewBox={`0 0 ${GRAPH_VIEWBOX.width} ${GRAPH_VIEWBOX.height}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full max-w-[min(100%,78rem)]"
        role="presentation"
      >
        <title>Family graph</title>

        {SPOUSE_EDGES.map(([oneId, twoId]) => {
          const one = personById(oneId);
          const two = personById(twoId);
          if (one === undefined || two === undefined) return null;
          const isLit = highlight.edges.has(edgeKey(oneId, twoId));
          const on = active.has(oneId) && active.has(twoId);
          return (
            <motion.line
              key={edgeKey(oneId, twoId)}
              x1={one.x}
              y1={one.y}
              x2={two.x}
              y2={two.y}
              strokeWidth={1.5}
              strokeDasharray="5 8"
              className={isLit ? 'stroke-primary' : 'stroke-muted-foreground'}
              animate={{ opacity: isLit ? 1 : lit ? DIMMED : on ? 0.5 : RESTING }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
            />
          );
        })}

        {PARENT_EDGES.map((edge, index) => {
          const parent = personById(edge.parent);
          const child = personById(edge.child);
          if (parent === undefined || child === undefined) return null;
          const isLit = highlight.edges.has(edgeKey(edge.parent, edge.child));
          const on = active.has(edge.parent) && active.has(edge.child);
          const d = parentPath(parent, child);
          return (
            <g key={`${edge.parent}-${edge.child}`}>
              <motion.path
                d={d}
                fill="none"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-muted-foreground"
                initial={false}
                animate={{
                  pathLength: drawn && on ? 1 : drawn ? 0.001 : 0,
                  opacity: lit ? DIMMED : on ? 0.62 : RESTING,
                }}
                transition={{
                  pathLength: drawn
                    ? { duration: DRAW, ease: EASE_OUT, delay: index * 0.045 }
                    : { duration: 0 },
                  opacity: { duration: 0.4, ease: EASE_OUT },
                }}
              />

              {/* The route, overdrawn in light, with a dash running along it like a current. */}
              {isLit ? (
                <>
                  <motion.path
                    d={d}
                    fill="none"
                    strokeWidth={9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="stroke-primary"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.18 }}
                    transition={{ duration: 0.35, ease: EASE_OUT }}
                  />
                  <motion.path
                    d={d}
                    fill="none"
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="stroke-primary"
                    initial={motionOn ? { pathLength: 0 } : false}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.45, ease: EASE_OUT }}
                  />
                  {motionOn ? (
                    <motion.path
                      d={d}
                      fill="none"
                      strokeWidth={3.4}
                      strokeLinecap="round"
                      strokeDasharray="14 210"
                      className="stroke-primary"
                      initial={{ strokeDashoffset: 224 }}
                      animate={{ strokeDashoffset: 0 }}
                      transition={{
                        duration: 1.6,
                        ease: 'linear',
                        repeat: Number.POSITIVE_INFINITY,
                      }}
                    />
                  ) : null}
                </>
              ) : null}
            </g>
          );
        })}

        {PEOPLE.map((person, index) => {
          const isFocus = person.id === focusId;
          const isLit = highlight.nodes.has(person.id);
          const on = active.has(person.id);
          const bright = isFocus || isLit;
          return (
            <motion.g
              key={person.id}
              className="[transform-box:fill-box] [transform-origin:center]"
              initial={motionOn ? { opacity: 0, scale: 0.4 } : false}
              animate={{
                opacity: bright ? 1 : lit ? DIMMED : on ? 0.72 : RESTING,
                scale: on || bright ? 1 : 0.82,
              }}
              transition={{
                duration: 0.5,
                ease: EASE_OUT,
                delay: motionOn ? index * STAGGER_SECONDS : 0,
              }}
            >
              {isFocus ? (
                <>
                  <motion.circle
                    cx={person.x}
                    cy={person.y}
                    r={34}
                    className="fill-primary/10"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.5, ease: EASE_OUT }}
                    style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  />
                  <circle
                    cx={person.x}
                    cy={person.y}
                    r={19}
                    fill="none"
                    strokeWidth={1.5}
                    className="stroke-primary/80"
                  />
                </>
              ) : null}
              <circle
                cx={person.x}
                cy={person.y}
                r={bright ? 7 : 5.5}
                strokeWidth={1.5}
                className={
                  bright
                    ? 'fill-primary stroke-primary'
                    : 'fill-background stroke-muted-foreground'
                }
              />
            </motion.g>
          );
        })}
      </svg>
    </motion.div>
  );
}

export const LivingGraph = memo(LivingGraphImpl);
