import {
  BubbleChatQuestionIcon,
  Camera01Icon,
  EyeOffIcon,
  Route01Icon,
  UserAdd01Icon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { memo, useRef } from 'react';
import { useActProgress, useStageReport } from '../hooks/use-act-progress';
import { PersonName } from '../PersonName';
import { Reveal, RevealItem } from '../Reveal';
import { SpotlightCard } from '../SpotlightCard';
import { kinship } from '../utils/kinship';

interface ActQuestionProps {
  readonly focusId: string;
  readonly onHighlight: (id: string | null) => void;
  readonly onStage: (stage: number) => void;
}

interface Capability {
  readonly icon: IconSvgElement;
  readonly title: string;
  readonly fact: string;
}

/** Museum-label schema: one capability, one plain fact. No persuasion in the labels. */
const CAPABILITIES: readonly Capability[] = [
  {
    icon: UserGroupIcon,
    title: 'Ego-centric canvas',
    fact: 'Any person can be the centre. Every label re-reads on the spot.',
  },
  {
    icon: Route01Icon,
    title: 'Kinship paths',
    fact: 'Named to the exact degree, with the route shown hop by hop.',
  },
  {
    icon: Camera01Icon,
    title: 'Sketch import',
    fact: 'Photograph a hand-drawn tree. Review the draft line by line before it saves.',
  },
  {
    icon: BubbleChatQuestionIcon,
    title: 'Plain-language questions',
    fact: 'Answered by walking the real graph, never by guessing.',
  },
  {
    icon: UserAdd01Icon,
    title: 'Invited branches',
    fact: 'A relative anchors themselves to the right person. Additive only.',
  },
  {
    icon: EyeOffIcon,
    title: 'Living-person privacy',
    fact: 'Publishing a tree never publishes the living people inside it.',
  },
];

/**
 * Act 5 — a question. Device: a stacking record grid, plus pointer response on each card.
 *
 * This was a horizontal rail twice over, first panned by scroll position and then as a
 * snapping scroller. Both were wrong for the same reason: sideways travel inside a vertically
 * scrolling page either moves the text while it is being read or hides it behind a gesture.
 * The records stack on a phone, pair up at `sm`, and sit three across from `md`.
 */
function ActQuestionImpl({ focusId, onHighlight, onStage }: ActQuestionProps) {
  const section = useRef<HTMLElement>(null);
  const { span } = useActProgress(section);
  useStageReport(span, 3, onStage);
  const answer = kinship('you', 'kabir');

  return (
    <section
      ref={section}
      className="relative z-10 border-border/60 border-t bg-background/80 sm:backdrop-blur-[2px]"
      aria-labelledby="act-question"
    >
      <div className="mx-auto w-full max-w-5xl px-4 py-20 sm:px-6 sm:py-28">
        <Reveal index={0}>
          <h2
            id="act-question"
            className="scroll-mt-24 text-balance font-heading font-semibold text-2xl tracking-tight sm:text-4xl"
          >
            Then ask it something
          </h2>
        </Reveal>

        <Reveal index={1} className="mt-6 max-w-2xl">
          <p className="font-heading text-lg leading-snug sm:text-xl">
            &ldquo;How is <PersonName id="kabir" focusId={focusId} onHighlight={onHighlight} />{' '}
            related to me?&rdquo;
          </p>
          <p className="mt-3 font-heading font-semibold text-lg text-primary">{answer.label}</p>
          <p className="text-muted-foreground text-sm">{answer.gloss}.</p>
          <ol className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground text-sm">
            {answer.path.map((hop, position) => (
              <li key={`${position}-${hop}`} className="flex items-center gap-1.5">
                {position === 0 ? null : <span aria-hidden={true}>&rarr;</span>}
                <span className={position === 0 ? 'text-foreground' : undefined}>{hop}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-muted-foreground text-sm leading-relaxed">
            Ask about <PersonName id="vikram" focusId={focusId} onHighlight={onHighlight} /> and
            the answer is{' '}
            <span className="text-foreground">{kinship('you', 'vikram').label}</span>, not
            Chacha. He is your father&rsquo;s elder brother, and the word turns on the order
            they were born in. Relatree keeps the distinctions your family already makes rather
            than flattening them into one word.
          </p>
        </Reveal>

        {/*
          A plain responsive grid, never a horizontal scroller. Sideways scrolling inside a
          vertically scrolling page fights the reader's thumb and hides content behind a
          gesture nobody is looking for: on a phone the records simply stack.
        */}
        <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 md:gap-5">
          {CAPABILITIES.map((capability, index) => (
            <RevealItem key={capability.title} index={index} className="h-full">
              <SpotlightCard className="h-full rounded-lg border border-border bg-card p-5">
                <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <HugeiconsIcon
                    icon={capability.icon}
                    size={22}
                    strokeWidth={1.5}
                    aria-hidden={true}
                  />
                </span>
                <h3 className="mt-3 font-heading font-semibold text-base leading-snug">
                  {capability.title}
                </h3>
                <p className="mt-2 text-muted-foreground text-sm leading-relaxed">
                  {capability.fact}
                </p>
              </SpotlightCard>
            </RevealItem>
          ))}
        </ul>
      </div>
    </section>
  );
}

/*
 * Memoised. Stage, focus and peak all live on the island root, so without this every scroll
 * state change re-rendered all six acts as well as the graph. Profiling on a throttled phone
 * attributed the scroll jank to exactly those reconciles, not to the animation itself.
 */
export const ActQuestion = memo(ActQuestionImpl);
