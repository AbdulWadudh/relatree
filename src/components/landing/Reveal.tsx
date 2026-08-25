import { motion } from 'motion/react';
import { type ReactNode, useRef } from 'react';
import { type RevealState, revealDelay, useReveal } from './hooks/use-reveal';
import { EASE_OUT, ENTER_SECONDS, REVEAL_SHIFT, STAGGER_SECONDS } from './utils/motion-tokens';

interface RevealProps {
  readonly index?: number;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Motion props for a reveal.
 *
 * `animate` is present from the very first render, even in the `static` state where it
 * resolves to the finished values. That is deliberate: if `animate` only appears on a later
 * render, Motion has already treated the element as static and will not write the style at
 * all, which is exactly how an earlier version of this silently animated nothing.
 *
 * Going *to* hidden is instantaneous, because it only ever happens to elements measured as
 * off screen. Going to shown is the animation the reader actually sees.
 */
function revealProps(state: RevealState, index: number) {
  const hidden = state === 'hidden';
  return {
    initial: false as const,
    animate: { opacity: hidden ? 0 : 1, y: hidden ? REVEAL_SHIFT : 0 },
    transition: {
      duration: hidden ? 0 : ENTER_SECONDS,
      ease: EASE_OUT,
      delay: hidden ? 0 : revealDelay(index, STAGGER_SECONDS),
    },
  };
}

/** A block that arrives as it enters the viewport. */
export function Reveal({ index = 0, className, children }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useReveal(ref);

  return (
    <motion.div
      ref={ref}
      data-reveal={state}
      className={className}
      {...revealProps(state, index)}
    >
      {children}
    </motion.div>
  );
}

/** The same, as a list item, for lists that must stay `ul > li`. */
export function RevealItem({ index = 0, className, children }: RevealProps) {
  const ref = useRef<HTMLLIElement>(null);
  const state = useReveal(ref);

  return (
    <motion.li
      ref={ref}
      data-reveal={state}
      className={className}
      {...revealProps(state, index)}
    >
      {children}
    </motion.li>
  );
}

/**
 * A record settling into place, hinged from its top edge.
 *
 * Deliberately not a fade-up: six acts must not all move the same way, so this one reads as
 * paper being laid down. `rotateX` is RTL-neutral, unlike a horizontal entrance.
 */
export function SettleIn({ index = 0, className, children }: RevealProps) {
  const ref = useRef<HTMLLIElement>(null);
  const state = useReveal(ref);
  const hidden = state === 'hidden';

  return (
    <motion.li
      ref={ref}
      data-reveal={state}
      className={className}
      style={{ transformPerspective: 900, originY: 0 }}
      initial={false}
      animate={{
        opacity: hidden ? 0 : 1,
        rotateX: hidden ? -20 : 0,
        y: hidden ? 14 : 0,
      }}
      transition={{
        duration: hidden ? 0 : ENTER_SECONDS,
        ease: EASE_OUT,
        delay: hidden ? 0 : revealDelay(index, STAGGER_SECONDS),
      }}
    >
      {children}
    </motion.li>
  );
}
