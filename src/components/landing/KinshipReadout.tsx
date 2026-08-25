import { AnimatePresence, motion } from 'motion/react';
import { personById } from './utils/family-data';
import { kinship } from './utils/kinship';
import { EASE_OUT, ENTER_SECONDS, EXIT_SECONDS, STAGGER_SECONDS } from './utils/motion-tokens';

interface KinshipReadoutProps {
  /** The person being pointed at, or null when nothing is lit. */
  readonly targetId: string | null;
  readonly focusId: string;
}

/** "your" when reading from yourself, otherwise "Priya’s". */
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

  const { label, gloss } = kinship(focusId, targetId);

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
 * The other half of the signature move: while a name in the copy is lit, this says how the
 * two people are related and then counts the steps out loud.
 *
 * Pinned to the block-end edge so it never reflows the paragraph being read.
 */
export function KinshipReadout({ targetId, focusId }: KinshipReadoutProps) {
  const target = targetId === null ? undefined : personById(targetId);
  const relation = targetId === null ? null : kinship(focusId, targetId);
  const focusName = focusId === 'you' ? 'you' : (personById(focusId)?.name ?? focusId);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[max(1rem,env(safe-area-inset-bottom))]">
      <AnimatePresence>
        {target === undefined || relation === null ? null : (
          <motion.div
            key={target.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: ENTER_SECONDS, ease: EASE_OUT }}
            className="mx-4 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-background/95 px-4 py-3 shadow-lg backdrop-blur-sm"
          >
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
                    </motion.li>
                  ))}
                </ol>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
