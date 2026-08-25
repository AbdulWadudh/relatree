import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { KinshipSummary } from './KinshipSummary';
import { demoKinship } from './utils/demo-family';
import { personById } from './utils/family-data';

interface PersonNameProps {
  readonly id: string;
  /** Who the tree is currently being read from. Changes what this name means. */
  readonly focusId: string;
}

/**
 * Base UI's default is 600ms, tuned for link previews that must not fire while a pointer
 * crosses a paragraph. This card is the answer to the sentence being read, so it has to arrive
 * with the gesture rather than most of a second later.
 */
const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 120;

/**
 * A person's name set inline in running copy. Pointing at it, or tabbing to it, shows how that
 * person is related to whoever the tree is currently being read from.
 *
 * The relationship is also written into the accessible name, so the fact is available without
 * performing the interaction at all — which is the part a hover card cannot do by itself.
 *
 * Target size: WCAG 2.5.8 exempts targets rendered inline within a sentence, which is the
 * only reason this is allowed to be smaller than the 44px used everywhere else on the page.
 * Growing it to 44px would force the paragraph's leading apart and wreck the measure.
 */
export function PersonName({ id, focusId }: PersonNameProps) {
  const person = personById(id);
  if (person === undefined) return null;

  const { label } = demoKinship(focusId, id);

  return (
    <HoverCard>
      <HoverCardTrigger
        render={<button type="button" />}
        /*
         * An explicit, derived id. Base UI generates one from `useId` otherwise, and HonoX
         * hydrates each island as its *own* React root — so the server counter and the client
         * counter disagree and React reports a hydration mismatch it will not patch up. Left
         * alone that is not cosmetic: the id is what the popup's ARIA relationship points at.
         */
        id={`person-${id}-trigger`}
        delay={OPEN_DELAY_MS}
        closeDelay={CLOSE_DELAY_MS}
        className="-my-0.5 inline cursor-pointer scroll-mt-24 rounded-sm py-0.5 font-medium text-foreground underline decoration-primary/45 decoration-dotted underline-offset-4 transition-colors hover:decoration-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        {person.name}
        <span className="sr-only">, {label}. Show the connection.</span>
      </HoverCardTrigger>

      {/*
        Anchored directly under the name rather than pinned to the viewport edge, so the answer
        stays beside the word that raised it. `bottom` is the block axis and survives RTL.

        `data-surface` is not decoration. The marketing theme is scoped to
        `[data-surface='marketing']` on the page's `<main>`, and this popup is portalled to
        `<body>` — outside that subtree — so it inherited the light `:root` tokens and painted a
        white card on a dark page. Re-declaring the surface on the popup puts the tokens back on
        the element that reads them. Every portalled surface raised from a marketing page needs
        this until the attribute moves up to `<body>`.
      */}
      <HoverCardContent
        side="bottom"
        sideOffset={8}
        align="start"
        surface="marketing"
        /*
         * Elevation has to be built, not inherited, on this surface. `--popover` (0.198) sits
         * only 0.04 lightness above `--background` (0.155) and the registry's `ring-foreground/5`
         * plus `shadow-lg` are both effectively invisible against a near-black page — the card
         * rendered correctly, on top, at full opacity, and still read as "not there". A lifted
         * background, a border with real contrast, and a shadow dark enough to register on dark
         * are what separate it from the page.
         */
        className="w-auto max-w-xs border border-primary/30 bg-[color-mix(in_oklch,var(--card),var(--foreground)_7%)] shadow-2xl shadow-black/80 ring-0"
      >
        <KinshipSummary focusId={focusId} targetId={id} />
      </HoverCardContent>
    </HoverCard>
  );
}
