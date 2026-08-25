import { motion } from 'motion/react';
import { demoKinship } from './utils/demo-family';
import { personById } from './utils/family-data';
import { EASE_OUT, EXIT_SECONDS, STAGGER_SECONDS } from './utils/motion-tokens';

interface KinshipSummaryProps {
  readonly focusId: string;
  readonly targetId: string;
}

/** "your" when reading from yourself, otherwise "Priya's". */
function possessive(focusId: string, focusName: string): string {
  return focusId === 'you' ? 'your' : `${focusName}’s`;
}

/**
 * The relationship as a sentence somebody would actually say.
 *
 * An earlier version printed `Kabir read from Priya: Son`, the data model talking, not
 * English. The reader should not have to work out what "read from" means.
 */
function sentence(focusId: string, targetId: string): string {
  const target = personById(targetId);
  const focus = personById(focusId);
  if (target === undefined || focus === undefined) return '';

  const focusName = focusId === 'you' ? 'you' : focus.name;
  const { label, gloss } = demoKinship(focusId, targetId);

  if (label === 'Aap') return `${target.name} is where you are reading the tree from.`;
  if (label === 'No recorded link') {
    return `${target.name} has no recorded link to ${focusName}.`;
  }
  if (label === 'Related') {
    return `${target.name} is related to ${focusName}, ${gloss}.`;
  }
  return `${target.name} is ${possessive(focusId, focus.name)} ${label}.`;
}

/**
 * The person at one hop of the route.
 *
 * `path` and `via` are index-aligned by construction — the label at position `n` describes the
 * person whose id sits at `via[n]` — and `kinship.test.ts` asserts they stay the same length.
 * Falls back to an empty string rather than throwing: a missing name should cost the bracket,
 * not the whole card.
 */
function nameAt(via: readonly string[], position: number): string {
  const id = via[position];
  if (id === undefined) return '';
  return personById(id)?.name ?? '';
}

/**
 * The relationship, then the route counted out hop by hop.
 *
 * Positioning lives with the caller: this is the body of the hover card `PersonName` raises,
 * and where that card sits is the card's business, not the content's.
 */
export function KinshipSummary({ focusId, targetId }: KinshipSummaryProps) {
  const target = personById(targetId);
  const relation = demoKinship(focusId, targetId);
  const focusName = focusId === 'you' ? 'you' : (personById(focusId)?.name ?? focusId);

  if (target === undefined) return null;

  return (
    <>
      <p className="font-heading font-semibold text-sm leading-snug">
        {sentence(focusId, target.id)}
      </p>
      {relation.path.length < 2 ? null : (
        <>
          <p className="mt-2 text-muted-foreground text-xs">Counting from {focusName}:</p>
          <ol className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {relation.path.map((hop, position) => (
              // Hops repeat by design: "Mother" can appear twice in one route.
              <motion.li
                key={`${target.id}-${position}-${hop}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: EXIT_SECONDS,
                  ease: EASE_OUT,
                  delay: position * STAGGER_SECONDS,
                }}
                className="flex items-center gap-1.5 text-muted-foreground text-xs"
              >
                {position === 0 ? null : <span aria-hidden={true}>&rarr;</span>}
                <span className={position === 0 ? 'text-foreground' : 'text-primary'}>
                  {hop}
                </span>
                {/*
                  The term leads and the name follows in brackets, not the other way round.
                  The route is the product's argument — "a mausi's daughter is a sister, so her
                  son is a bhanja" — and reading it as names would lose that entirely. The name
                  is here so the reader can tell *which* Beti, which is a different question.

                  Skipped at the head, where the label already is the person.
                */}
                {position === 0 ? null : (
                  <span className="text-muted-foreground/70">
                    ({nameAt(relation.via, position)})
                  </span>
                )}
              </motion.li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
