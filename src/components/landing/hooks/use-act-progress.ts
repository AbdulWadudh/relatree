import { type MotionValue, useMotionValue, useMotionValueEvent } from 'motion/react';
import { type RefObject, useEffect, useState } from 'react';
import { subscribe } from '../utils/scroll-driver';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

export interface ActProgress {
  /**
   * Travel of the act across the viewport. Rests at 1 — the finished, fully-revealed state —
   * so that with no JavaScript, or with reduced motion, every reveal reads as complete.
   */
  readonly span: MotionValue<number>;
  /** Travel within a pinned act. Rests at 0, which is that act's readable opening state. */
  readonly pin: MotionValue<number>;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(REDUCED_MOTION).matches;
}

/**
 * Scroll-linked progress for one act, measured against the app's real scroll container.
 *
 * The resting values are the *finished* state on purpose: nothing here ever hides content
 * that the server already rendered, so a reduced-motion visitor sees the whole page and a
 * scroll subscription is simply never attached.
 */
export function useActProgress(ref: RefObject<HTMLElement | null>): ActProgress {
  const span = useMotionValue(1);
  const pin = useMotionValue(0);

  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    // Reduced motion attaches nothing at all, so the resting values stand and the page
    // renders as its finished state. It also costs zero scroll work.
    if (window.matchMedia(REDUCED_MOTION).matches) return;
    return subscribe(element, span, pin);
  }, [ref, span, pin]);

  return { span, pin };
}

/**
 * False during server render and the first client render, so hydration always matches the
 * static markup, then true once it is known that motion is welcome. Components use it to
 * opt *into* motion, never to hide anything.
 */
export function useMotionEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia(REDUCED_MOTION);
    const sync = () => setEnabled(!reduced.matches);
    sync();
    reduced.addEventListener('change', sync);
    return () => reduced.removeEventListener('change', sync);
  }, []);

  return enabled;
}

/**
 * Tells the page which growth stage to show while this act occupies the viewport.
 *
 * Silent at rest, which is deliberate: with no scroll subscription the page keeps whatever
 * stage it started on, and that starting stage is the complete tree.
 */
export function useStageReport(
  span: MotionValue<number>,
  stage: number,
  onStage: (stage: number) => void,
): void {
  useMotionValueEvent(span, 'change', (value) => {
    if (value > 0.4 && value < 0.96) onStage(stage);
  });
}

export { prefersReducedMotion };
