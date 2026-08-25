import { memo, useRef } from 'react';
import { Badge } from '@/components/ui/badge';
import { useActProgress, useStageReport } from '../hooks/use-act-progress';
import { PersonName } from '../PersonName';
import { Reveal, SettleIn } from '../Reveal';
import { isLiving, personById } from '../utils/family-data';
import { kinship } from '../utils/kinship';

interface ActBranchProps {
  readonly focusId: string;
  readonly onHighlight: (id: string | null) => void;
  readonly onStage: (stage: number) => void;
}

const BRANCH = ['you', 'rohan', 'meera', 'arun', 'kamla', 'hari'] as const;

/**
 * Act 3 — a branch. Device: flow and in, at a plain stagger.
 *
 * The quietest act on the page and the one carrying the most reading matter. It is the
 * silence before the peak, so it gets no choreography beyond a staggered arrival: every
 * person is a record with the same fields in the same order, never a bubble.
 */
function ActBranchImpl({ focusId, onHighlight, onStage }: ActBranchProps) {
  const section = useRef<HTMLElement>(null);
  const { span } = useActProgress(section);
  useStageReport(span, 2, onStage);

  return (
    <section
      ref={section}
      className="relative z-10 border-border/60 border-t bg-background/80 sm:backdrop-blur-[2px]"
      aria-labelledby="act-branch"
    >
      <div className="mx-auto w-full max-w-3xl px-4 py-20 sm:px-6 sm:py-28">
        <Reveal index={0}>
          <h2
            id="act-branch"
            className="scroll-mt-24 text-balance font-heading font-semibold text-2xl tracking-tight sm:text-4xl"
          >
            A branch, with its paperwork
          </h2>
          <p className="mt-4 max-w-xl text-pretty text-muted-foreground leading-relaxed">
            Add <PersonName id="meera" focusId={focusId} onHighlight={onHighlight} /> and her
            parents arrive with her. Each person is a record rather than a bubble: a name, a
            year, a place, and whether they are still living.
          </p>
        </Reveal>

        <ul className="mt-10 divide-y divide-border border-border border-y">
          {BRANCH.map((id, index) => {
            const person = personById(id);
            if (person === undefined) return null;
            const living = isLiving(person);
            return (
              <SettleIn key={id} index={index + 1} className="flex items-center gap-x-3 py-3">
                <span className="shrink-0 font-heading font-semibold text-base">
                  {id === 'you' ? 'You' : person.name}
                </span>
                {/*
                  The relationship is the one value that changes per reader, so it is the one
                  thing given a badge. Everything else on the row is fixed fact.
                */}
                <Badge
                  variant={id === 'you' ? 'secondary' : 'default'}
                  className="shrink-0 bg-primary/15 text-primary"
                >
                  {kinship('you', id).label}
                </Badge>
                {/*
                  Spelled out rather than tabulated. An earlier version printed the year and
                  the place as bare values in their own columns, and with no header above them
                  a reader had no way to know that "Nagpur" was a birthplace.
                */}
                <span className="ms-auto truncate text-end text-muted-foreground text-xs tabular-nums sm:text-sm">
                  {living
                    ? `Born ${person.born} in ${person.place} · Living`
                    : `Born ${person.born} in ${person.place} · Died ${person.died}`}
                </span>
              </SettleIn>
            );
          })}
        </ul>

        <Reveal index={5}>
          <p className="mt-6 text-muted-foreground text-sm leading-relaxed">
            A record with no end year is a living person. Publishing a tree never publishes
            them. That is a rule in the database, not a setting somebody can forget to tick.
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
export const ActBranch = memo(ActBranchImpl);
