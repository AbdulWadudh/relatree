import { type ReactNode, useEffect, useRef } from 'react';
import { useMotionEnabled } from './hooks/use-act-progress';

interface SpotlightCardProps {
  /** Maximum degrees of lean at the card's edges. */
  readonly tilt?: number;
  readonly className?: string;
  readonly children: ReactNode;
}

const GLOW =
  'radial-gradient(18rem circle at var(--spot-x, 50%) var(--spot-y, 50%), color-mix(in oklch, var(--primary) 22%, transparent), transparent 62%)';

/**
 * A card that answers the pointer: light follows the cursor across it and the card leans
 * slightly toward it.
 *
 * Written against the DOM rather than through motion values, deliberately. Two earlier
 * attempts wired this through springs and neither ever lit, because the failure was silent:
 * the value simply never propagated and nothing in the type system or the tests could see it.
 * A CSS custom property and a class-driven fade cannot fail that way, and the whole effect is
 * still `transform` and `opacity` only.
 *
 * The light paints *above* the card's own background and below the content: at `-z-10`, which
 * is where it started, an opaque `bg-card` hides it completely.
 */
export function SpotlightCard({ tilt = 6, className, children }: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const motionOn = useMotionEnabled();

  /*
   * Listeners are attached imperatively rather than as JSX props. The card is decoration, not
   * a control: it has no role, nothing to activate and nothing to announce, so hanging mouse
   * handlers off it in markup is exactly the accessibility smell the linter flags. Doing it
   * here also keeps every pointer move out of React's synthetic event system.
   */
  useEffect(() => {
    const element = ref.current;
    if (element === null || !motionOn) return;

    const track = (event: MouseEvent) => {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      element.style.setProperty('--spot-x', `${(x * 100).toFixed(1)}%`);
      element.style.setProperty('--spot-y', `${(y * 100).toFixed(1)}%`);
      element.style.transform = `perspective(1000px) rotateX(${((0.5 - y) * 2 * tilt).toFixed(2)}deg) rotateY(${((x - 0.5) * 2 * tilt).toFixed(2)}deg)`;
    };

    const release = () => {
      element.style.transform = '';
      element.style.setProperty('--spot-x', '50%');
      element.style.setProperty('--spot-y', '50%');
    };

    element.addEventListener('mousemove', track);
    element.addEventListener('mouseleave', release);
    return () => {
      element.removeEventListener('mousemove', track);
      element.removeEventListener('mouseleave', release);
    };
  }, [motionOn, tilt]);

  return (
    <div
      ref={ref}
      className={`group/spot relative isolate overflow-hidden transition-transform duration-150 ease-out ${className ?? ''}`}
    >
      <span
        aria-hidden={true}
        style={{ backgroundImage: GLOW }}
        className="pointer-events-none absolute inset-0 z-0 rounded-[inherit] opacity-0 transition-opacity duration-300 ease-out group-hover/spot:opacity-100"
      />
      <span className="relative z-10 block">{children}</span>
    </div>
  );
}
