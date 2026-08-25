/**
 * The reading column.
 *
 * One centred measure at every width. An earlier version split the page in two and gave one
 * half to an animated graph; it was removed because a single shared graph could not be kept
 * off the copy — behind the text below the breakpoint, and crossing it during any transition
 * above. The page now carries its argument in type, and the motion belongs to the components
 * that hold the words.
 *
 * Padding is logical (`px-*` resolves to inline padding), so RTL needs no second rule.
 */

/** Goes on the `<section>`. */
export const ACT_SECTION =
  'relative z-10 border-border/60 border-t bg-background/80 sm:backdrop-blur-[2px]';

const COLUMN_BASE = 'relative mx-auto w-full px-4 py-20 sm:px-6 sm:py-28';

/** Body acts: a single reading measure. */
export const ACT_COLUMN = `${COLUMN_BASE} max-w-3xl`;

/** Acts carrying a grid or a table, which need more room than a paragraph wants. */
export const ACT_COLUMN_WIDE = `${COLUMN_BASE} max-w-5xl`;
