import { motion, useTransform } from 'motion/react';
import { memo, useRef } from 'react';
import { useActProgress, useStageReport } from '../hooks/use-act-progress';
import { PersonName } from '../PersonName';
import { Reveal } from '../Reveal';
import { personById } from '../utils/family-data';
import { kinship } from '../utils/kinship';
import { window01 } from '../utils/scroll-math';

interface ActPairProps {
  readonly focusId: string;
  readonly onHighlight: (id: string | null) => void;
  readonly onStage: (stage: number) => void;
}

/** Both readings are computed, not written. Changing the data changes the copy. */
const READINGS = [
  { from: 'you', to: 'meera' },
  { from: 'meera', to: 'you' },
] as const;

/**
 * Act 2 — two people. Device: reveal, as a change of state rather than a wipe.
 *
 * Both readings are on screen the whole time; only the reading head moves. That keeps the
 * act complete at rest, which is what a reduced-motion visitor gets.
 */
function ActPairImpl({ focusId, onHighlight, onStage }: ActPairProps) {
  const section = useRef<HTMLElement>(null);
  const { span } = useActProgress(section);
  useStageReport(span, 1, onStage);
  const head = useTransform(span, (value) => window01(value, 0.45, 0.72) * 100);
  const headY = useTransform(head, (value) => `${value}%`);

  return (
    <section
      ref={section}
      className="relative z-10 border-border/60 border-t bg-background/80 sm:backdrop-blur-[2px]"
      aria-labelledby="act-pair"
    >
      <div className="mx-auto w-full max-w-3xl px-4 py-20 sm:px-6 sm:py-28">
        <Reveal index={0}>
          <h2
            id="act-pair"
            className="scroll-mt-24 text-balance font-heading font-semibold text-2xl tracking-tight sm:text-4xl"
          >
            The same line, read from both ends
          </h2>
        </Reveal>

        <Reveal index={1}>
          <p className="mt-4 max-w-xl text-pretty text-muted-foreground leading-relaxed">
            <PersonName id="meera" focusId={focusId} onHighlight={onHighlight} /> is your
            mother. You are her child. One edge, two truths, and every chart you have ever seen
            picks one of them and freezes it.
          </p>
        </Reveal>

        <Reveal index={2} className="relative mt-10">
          {/* The reading head. Decorative: each row states its own direction in text. */}
          <motion.span
            aria-hidden={true}
            style={{ y: headY }}
            className="absolute inset-s-0 top-0 h-1/2 w-0.5 bg-primary"
          />
          <dl className="divide-y divide-border border-border border-y">
            {READINGS.map(({ from, to }) => {
              const reader = personById(from);
              const subject = personById(to);
              if (reader === undefined || subject === undefined) return null;
              return (
                <div key={`${from}-${to}`} className="flex flex-wrap gap-x-4 gap-y-1 ps-5 py-5">
                  <dt className="min-w-40 text-muted-foreground text-sm">
                    Read from {from === 'you' ? 'you' : reader.name}
                  </dt>
                  <dd className="font-heading font-semibold text-base">
                    {to === 'you' ? 'You' : subject.name}
                    <span className="text-muted-foreground"> is </span>
                    <span className="text-primary">{kinship(from, to).label}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </Reveal>

        <Reveal index={3}>
          <p className="mt-6 text-muted-foreground text-sm leading-relaxed">
            Relatree stores the edge. The words are computed, every time, from wherever you
            happen to be reading.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/*
 * Memoised. Stage, focus and peak all live on the island root, so without this every scroll
 * state change re-rendered all six acts as well as the graph. Profiling on a throttled phone
 * attributed the scroll jank to exactly those reconciles, not to the animation itself.
 */
export const ActPair = memo(ActPairImpl);
