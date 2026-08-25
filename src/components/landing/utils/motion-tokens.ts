import { cubicBezier } from 'motion/react';

/**
 * Shared motion constants.
 *
 * Only `transform` and `opacity` are ever animated from these values. Nothing here may be
 * used to drive width, height, or an inset property.
 */

/** Cubic-bezier control points. Tuples, because Motion types eases positionally. */
export type Ease = [number, number, number, number];

/** Decelerating. Everything that arrives uses this. */
export const EASE_OUT: Ease = [0.16, 1, 0.3, 1];

/**
 * The same curve as a function. `transition` accepts the tuple above, but `useTransform`
 * only takes an easing function, and passing the tuple there is a type error rather than a
 * silent no-op.
 */
export const EASE_OUT_FN = cubicBezier(...EASE_OUT);

/** Symmetrical. For state changes that are neither an entrance nor an exit. */
export const EASE_IN_OUT: Ease = [0.65, 0, 0.35, 1];

export const ENTER_SECONDS = 0.5;

/** Exits run at roughly two thirds of an entrance, so leaving never outstays arriving. */
export const EXIT_SECONDS = 0.32;

/** 40ms per item, inside the 30–50ms band. */
export const STAGGER_SECONDS = 0.04;

/** Vertical offset for a reveal, in pixels. Applied as a transform, never as `top`. */
export const REVEAL_SHIFT = 18;

/** How far a card lifts under the pointer. Negative is toward the block-start edge. */
export const HOVER_LIFT = -4;

/** Pointer response. Interruptible by design: a spring re-targets rather than restarting. */
export const POINTER_SPRING = {
  type: 'spring',
  stiffness: 320,
  damping: 32,
  mass: 0.7,
} as const;

/** The share of an act's span given over to its entrance choreography. */
export const REVEAL_WINDOW = { start: 0.12, end: 0.55 } as const;

/**
 * Pointer feedback for a primary action.
 *
 * `cursor-pointer` is not redundant: Tailwind v4's preflight sets `cursor: default` on
 * `button`, so anything rendered as a real button feels inert without it. The lift and the
 * cast light are what make the press feel physical on a dark ground, where a plain
 * background-opacity change is close to invisible.
 */
export const CTA_INTERACTION =
  'cursor-pointer transition-[transform,box-shadow,background-color,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/30 active:translate-y-0 active:shadow-none';

/** The same idea for a secondary control: no cast light, but it must still move. */
export const QUIET_INTERACTION =
  'cursor-pointer transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/50 active:translate-y-0';
