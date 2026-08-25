import { AnimatePresence, motion, useMotionValueEvent } from 'motion/react';
import { memo, useRef } from 'react';
import { useActProgress, useStageReport } from '../hooks/use-act-progress';
import { Reveal } from '../Reveal';
import { PEOPLE, personById } from '../utils/family-data';
import { kinship } from '../utils/kinship';
import { EASE_OUT, ENTER_SECONDS, EXIT_SECONDS, STAGGER_SECONDS } from '../utils/motion-tokens';

interface ActTreeProps {
  readonly focusId: string;
  readonly onFocusChange: (id: string) => void;
  readonly onStage: (stage: number) => void;
  /** True while this act owns the screen, so the graph behind it can come forward. */
  readonly onPeak: (active: boolean) => void;
}

/** The two vantage points the act travels between. Both are real people in the graph. */
const VANTAGES = ['you', 'priya'] as const;

/**
 * Act 4 — a tree. Device: a pinned surface driven by scroll and by the pointer. The peak.
 *
 * Scrolling walks the focus from you to your cousin and every label on screen re-reads at
 * once. The buttons do the same job, so the act is fully operable by keyboard and is the
 * only control a reduced-motion visitor needs: with no scroll subscription attached, the
 * focus rests on you and the whole table is already legible.
 */
function ActTreeImpl({ focusId, onFocusChange, onStage, onPeak }: ActTreeProps) {
  const section = useRef<HTMLElement>(null);
  const { span, pin } = useActProgress(section);
  useStageReport(span, 3, onStage);

  /*
   * The focus shift belongs to this act and must not outlive it. Left alone, scrolling past
   * the peak parked the whole page on Priya, so the next act asked "how is Kabir related to
   * me?" while every name around it was still being read from somebody else.
   */
  useMotionValueEvent(pin, 'change', (value) => {
    if (span.get() > 0.92) return;
    onFocusChange(value > 0.5 ? 'priya' : 'you');
  });

  useMotionValueEvent(span, 'change', (value) => {
    onPeak(value > 0.3 && value < 0.86);
    if (value > 0.92) onFocusChange('you');
  });

  const reader = personById(focusId);

  return (
    <section
      ref={section}
      /*
       * `overflow-anchor: none`: when the focus flips, every label in this act is swapped at
       * once. Chrome's scroll anchoring reads that as content resizing and compensates by
       * moving the scroll position, which yanks the page ~400px at the exact moment the peak
       * is meant to land. The act opts out of being an anchor entirely.
       */
      className="relative z-10 h-[300dvh] border-border/60 border-t [overflow-anchor:none]"
      aria-labelledby="act-tree"
    >
      <div /* pt clears the sticky site header, which this pinned card would otherwise slide under. */
        className="sticky top-0 flex min-h-[100dvh] items-center px-3 pt-16 pb-4 sm:px-6 sm:py-10"
      >
        {/*
          A scrim only under the type, never across the whole frame: the graph comes forward
          for this act, and the table has to stay readable on top of it.
        */}
        <div className="mx-auto w-full max-w-5xl rounded-2xl bg-background/85 p-4 backdrop-blur-sm sm:p-8">
          <Reveal index={0}>
            <h2
              id="act-tree"
              className="scroll-mt-24 text-balance font-heading font-semibold text-2xl tracking-tight sm:text-4xl"
            >
              Move the centre. Every label re-reads.
            </h2>
            <p className="mt-3 max-w-xl text-pretty text-muted-foreground leading-relaxed sm:mt-4">
              Nothing about this family changed. The records are identical. Only where you are
              standing is different.
            </p>
          </Reveal>

          <Reveal index={1} className="mt-5 sm:mt-8">
            <div className="flex flex-wrap items-center gap-2">
              <span aria-hidden={true} className="me-1 text-muted-foreground text-sm">
                Reading from
              </span>
              <fieldset className="inline-flex rounded-lg border border-border p-1">
                <legend className="sr-only">Read the tree from</legend>
                {VANTAGES.map((id) => {
                  const person = personById(id);
                  const active = id === focusId;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onFocusChange(id)}
                      className={`inline-flex min-h-11 cursor-pointer items-center rounded-md px-4 font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      }`}
                    >
                      {id === 'you' ? 'You' : (person?.name ?? id)}
                    </button>
                  );
                })}
              </fieldset>
            </div>
          </Reveal>

          <Reveal index={2} className="mt-5 sm:mt-8">
            {/* Polite, so the wholesale relabelling is announced once rather than per row. */}
            <p aria-live="polite" className="sr-only">
              Now reading the tree from {focusId === 'you' ? 'you' : (reader?.name ?? focusId)}.
            </p>
            <dl className="grid gap-x-8 border-border border-t sm:grid-cols-2">
              {PEOPLE.map((person, rowIndex) => {
                const { label } = kinship(focusId, person.id);
                const isReader = person.id === focusId;
                return (
                  <div
                    key={person.id}
                    className="flex items-baseline justify-between gap-4 border-border border-b py-1.5 sm:py-3"
                  >
                    <dt className="font-heading font-semibold text-sm">
                      {person.id === 'you' ? 'You' : person.name}
                    </dt>
                    {/* Reserves one line so the swap below never collapses the row and shifts layout. */}
                    {/*
                      The peak's whole argument is that the words change. A dissolve would
                      read as a glitch; rolling the old label out and the new one in through
                      a mask reads as the label being *re-set*, which is what happened.
                    */}
                    <dd className="min-h-5 min-w-0 overflow-hidden text-end text-sm">
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                          key={label}
                          initial={{ y: 15, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: -12, opacity: 0 }}
                          transition={{
                            duration: isReader ? EXIT_SECONDS : ENTER_SECONDS,
                            ease: EASE_OUT,
                            delay: isReader ? 0 : (rowIndex % 7) * STAGGER_SECONDS,
                          }}
                          className={
                            isReader
                              ? 'block font-medium text-primary'
                              : 'block text-muted-foreground'
                          }
                        >
                          {isReader ? 'You are here' : label}
                        </motion.span>
                      </AnimatePresence>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </Reveal>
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
export const ActTree = memo(ActTreeImpl);
