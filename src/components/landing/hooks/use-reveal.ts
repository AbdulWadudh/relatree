import { type RefObject, useEffect, useState } from 'react';

/**
 * `static` renders the finished state with no motion styles at all. `hidden` and `shown` are
 * only ever used for elements that began their life off screen.
 */
export type RevealState = 'static' | 'hidden' | 'shown';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** How far into the viewport an element must come before it counts as arrived. */
const THRESHOLD = 0.2;

/**
 * Reveal state for a single element, decided by that element's own arrival in the viewport.
 *
 * The previous approach drove every reveal from its *section's* scroll progress, which meant
 * an item near the bottom of a section finished fading in while it was still hundreds of
 * pixels below the fold. The animation ran; nobody ever saw it. Progress belongs to the act,
 * arrival belongs to the element.
 *
 * Three states rather than two, because the first frame matters:
 *
 * - `static` on the server, on the first client render, and forever under reduced motion, so
 *   the markup ships complete and hydration always matches.
 * - `hidden` is assigned only after measuring that the element is genuinely off screen, so
 *   nothing that the reader can already see is ever hidden out from under them.
 * - `shown` once it intersects.
 *
 * The measurement and the decision happen in the same effect, so there is no frame in which
 * an on-screen element is mistakenly hidden.
 */
export function useReveal(ref: RefObject<Element | null>): RevealState {
  const [state, setState] = useState<RevealState>('static');

  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    if (window.matchMedia(REDUCED_MOTION).matches) return;

    const box = element.getBoundingClientRect();
    const alreadyVisible = box.top < window.innerHeight * 0.9 && box.bottom > 0;
    if (alreadyVisible) {
      setState('shown');
      return;
    }

    setState('hidden');
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setState('shown');
        observer.disconnect();
      },
      { threshold: THRESHOLD },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return state;
}

/** Capped so a long list does not leave its last item lagging half a second behind. */
export function revealDelay(index: number, step: number): number {
  return Math.min(index, 5) * step;
}
