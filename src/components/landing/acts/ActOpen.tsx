import { type MotionValue, motion, useTransform } from 'motion/react';
import { memo, useRef } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useActProgress, useMotionEnabled } from '../hooks/use-act-progress';
import { Reveal } from '../Reveal';
import { CTA_INTERACTION, QUIET_INTERACTION } from '../utils/motion-tokens';

/** Assembled line by line. Each line is a real line of the one heading, not a separate one. */
const HEADLINE = [
  'A family tree',
  'is not a picture.',
  'It is a question about',
  'where you are standing.',
] as const;

interface HeroLineProps {
  readonly progress: MotionValue<number>;
  readonly index: number;
  /** False until it is known that motion is welcome. See `useMotionEnabled`. */
  readonly enabled: boolean;
  readonly children: string;
}

/**
 * One line of the headline, drifting at its own rate.
 *
 * Nothing here is ever hidden. The hero is the first paint and the largest text on the page,
 * so it stays crisp and legible from the first frame; the motion comes from the lines
 * separating and closing as the act travels, not from an entrance that must hide them first.
 */
function HeroLine({ progress, index, enabled, children }: HeroLineProps) {
  const depth = 0.3 + index * 0.24;
  const y = useTransform(progress, [0, 1], [26 * depth, -78 * depth]);

  /*
   * Parallax has no safe resting value: this act's span rests at 1, which is the far end of
   * the travel, so leaving it bound would park the headline ~80px out of place for anyone
   * with reduced motion. The style is attached only once motion is known to be welcome, and
   * `enabled` is false during SSR and the first client render, so hydration still matches.
   */
  return (
    <motion.span style={enabled ? { y } : undefined} className="block">
      {children}
    </motion.span>
  );
}

interface ActOpenProps {
  readonly signedIn: boolean;
}

/**
 * Act 1 — one person. Device: differential parallax inside a pinned frame.
 *
 * Lead-anchored rather than centred, and it commits to the whole argument on the first
 * screen instead of teasing it. Loud by conviction, not by decoration.
 */

function ActOpenImpl({ signedIn }: ActOpenProps) {
  const section = useRef<HTMLElement>(null);
  const { span } = useActProgress(section);
  const motionOn = useMotionEnabled();
  const supportY = useTransform(span, [0, 1], [0, -26]);

  // 1.15 viewport-heights, not 1.7: the hero holds just long enough to read, then hands over.
  return (
    <section ref={section} className="relative z-10 h-[115dvh]" aria-labelledby="act-open">
      <div className="sticky top-0 flex min-h-[100dvh] items-center">
        <div className="relative mx-auto w-full max-w-5xl px-4 py-16 sm:px-6">
          <Reveal index={0}>
            <Badge variant="secondary">Building in the open &middot; Phase 1</Badge>
          </Reveal>

          <h1
            id="act-open"
            className="scroll-mt-24 mt-6 text-balance font-heading font-semibold text-[clamp(2.1rem,7.2vw,4.5rem)] leading-[1.04] tracking-tight"
          >
            {HEADLINE.map((line, index) => (
              <HeroLine key={line} progress={span} index={index} enabled={motionOn}>
                {line}
              </HeroLine>
            ))}
          </h1>

          <motion.div style={motionOn ? { y: supportY } : undefined}>
            <Reveal index={5}>
              <p className="mt-8 max-w-xl text-pretty text-base text-muted-foreground leading-relaxed sm:text-lg">
                Relatree stores the graph once, then re-reads every name, every relationship and
                every path from whoever you are looking through.
              </p>
            </Reveal>

            <Reveal index={6} className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button
                size="lg"
                className={CTA_INTERACTION}
                render={
                  signedIn ? <a href="/trees">Open a tree</a> : <a href="/signin">Sign In</a>
                }
              />
              <Button
                size="lg"
                variant="outline"
                className={QUIET_INTERACTION}
                nativeButton={false}
                render={<a href="/demo">Try the demo</a>}
              />
            </Reveal>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/*
 * Memoised. Stage, focus and peak all live on the island root, so without this every scroll
 * state change re-rendered all six acts as well as the graph. Profiling on a throttled phone
 * attributed the scroll jank to exactly those reconciles, not to the animation itself.
 */
export const ActOpen = memo(ActOpenImpl);
