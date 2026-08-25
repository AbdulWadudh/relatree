import { personById } from './utils/family-data';
import { kinship } from './utils/kinship';

interface PersonNameProps {
  readonly id: string;
  /** Who the tree is currently being read from. Changes what this name means. */
  readonly focusId: string;
  readonly onHighlight: (id: string | null) => void;
}

/**
 * A person's name set inline in running copy. Pointing at it, or tabbing to it, lights the
 * route from the current focus to that person in the graph behind the page.
 *
 * The relationship is also written into the accessible name, so the fact is available
 * without performing the interaction at all.
 *
 * Target size: WCAG 2.5.8 exempts targets rendered inline within a sentence, which is the
 * only reason this is allowed to be smaller than the 44px used everywhere else on the page.
 * Growing it to 44px would force the paragraph's leading apart and wreck the measure.
 */
export function PersonName({ id, focusId, onHighlight }: PersonNameProps) {
  const person = personById(id);
  if (person === undefined) return null;

  const { label } = kinship(focusId, id);

  return (
    <button
      type="button"
      onPointerEnter={() => onHighlight(id)}
      onPointerLeave={() => onHighlight(null)}
      onFocus={() => onHighlight(id)}
      onBlur={() => onHighlight(null)}
      className="-my-0.5 inline cursor-pointer scroll-mt-24 rounded-sm py-0.5 font-medium text-foreground underline decoration-primary/45 decoration-dotted underline-offset-4 transition-colors hover:decoration-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      {person.name}
      <span className="sr-only">, {label}. Show the connection.</span>
    </button>
  );
}
