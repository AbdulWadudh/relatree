import { createRoute } from 'honox/factory';
import { AppShell } from '@/components/AppShell';
import { EdgeLegend } from '@/components/canvas/EdgeLegend';
import {
  PALETTE_SCOPE_ATTRIBUTE,
  PALETTE_STYLE_ID,
  paletteStyleSheet,
} from '@/components/canvas/palette-style';
import { sampleNeighbourhood } from '@/components/canvas/sample-neighbourhood';
import { presentKinds } from '@/components/canvas/types';
import FamilyCanvas from '@/islands/canvas/FamilyCanvas';

/**
 * The tree canvas page.
 *
 * The server does three things: it seeds the island with a subgraph, it declares the generated
 * edge palette as custom properties, and it renders the legend. All three are deliberate.
 *
 * The palette is declared here rather than inside the island because that is what keeps an
 * override cheap: the first paint carries the generated colours, and a user override is one
 * inline custom property written after mount, which beats the stylesheet without re-rendering an
 * edge. It also means the canvas is correctly coloured before any JavaScript runs.
 *
 * The seed is currently the built-in sample. `fetchNeighbourhood` is out of scope for this slice,
 * so there is no query that returns parentage rows with their link property or `Relationship`
 * rows with their kind and status; `isSample` puts that on screen rather than leaving it to be
 * discovered.
 */
export default createRoute((c) => {
  const treeId = c.req.param('treeId');
  // The pattern cannot match without a segment, but the type allows it, and a 404 is the honest
  // answer to a request for a tree with no id rather than a seed built from `undefined`.
  if (treeId === undefined) return c.notFound();

  /*
   * `new Date()` here rather than inside the island: the island would read a different clock and
   * could disagree with the server across a year boundary. See `lib/relations/age.ts`.
   */
  const seed = sampleNeighbourhood(treeId, new Date());
  /*
   * `?focus=` decides who the tree is read from, so a shared link opens on the right person
   * (ARCHITECTURE.md §5.1). An id that is not in the seed is ignored rather than rejected: a
   * stale link from before someone was removed should still open the tree.
   */
  const requested = c.req.query('focus');
  const focused =
    requested !== undefined && seed.people.some((person) => person.id === requested)
      ? { ...seed, focusId: requested }
      : seed;

  return c.render(
    <AppShell branded={true} title="Family canvas" subtitle={seed.treeName}>
      {/*
        The palette scope. Wraps the canvas *and* the legend and picker, so one set of custom
        properties colours all three. Deliberately not the element carrying
        `data-canvas-surface` — that one is `touch-action: none`, which belongs to the React Flow
        viewport and would stop the panel below from scrolling on a phone.
      */}
      <div
        {...{ [PALETTE_SCOPE_ATTRIBUTE]: '' }}
        className="flex h-full min-h-0 flex-col overflow-hidden"
      >
        {/*
          Generated from `edge-palette.ts`, both themes, at request time. A stylesheet rather
          than inline styles because a per-theme value needs the `.dark` selector, and inline
          styles have no variants. Nothing user-supplied reaches it — see `paletteStyleSheet`.
        */}
        <style
          id={PALETTE_STYLE_ID}
          dangerouslySetInnerHTML={{ __html: paletteStyleSheet() }}
        />

        {seed.isSample ? (
          <p className="shrink-0 border-border border-b bg-muted/40 px-4 py-1.5 text-[11px] text-muted-foreground leading-snug">
            Sample data. This tree is not loaded from the database yet — the canvas, the colours
            and the routing are real; the family is not.
          </p>
        ) : null}

        <div className="relative min-h-0 flex-1">
          <FamilyCanvas seed={focused} />
        </div>

        {/*
          Static chrome: the legend, and nothing else. The colour picker used to live behind a disclosure here,
          which meant finding a relation in a list of twelve while already looking at the line you
          wanted to change; it moved onto each relationship row in the person editor instead.
        */}
        <div className="shrink-0 border-border border-t bg-card/80 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <EdgeLegend kinds={presentKinds(seed)} />
        </div>
      </div>
    </AppShell>,
    { title: 'Canvas' },
  );
});
