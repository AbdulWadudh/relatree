# A canvas you can actually read and edit: vivid relation colours, photos, ages, descent flow

- **Date:** 2026-08-25
- **Type:** feat
- **Scope:** `src/lib/canvas/`, `src/lib/relations/`, `src/components/canvas/`, `src/islands/canvas/`, `src/style.css`

## Summary
The canvas from the previous entry was reviewed on screen and largely rejected. Five things were
wrong or missing and all five are now done: the palette was muted to the point of reading as one
colour, cards showed no photograph and a birth year instead of an age, the relation badges were all
the same green, descent had no visible direction, and the canvas could not be edited at all. It can
now — draw a relationship, drag one onto a different person, remove one, and add, edit or remove a
person, with undo.

## Why the palette looked like one colour

Two separate causes, and the first was mine.

**Chroma was pinned at 0.105 across all twelve hues.** A single shared chroma is capped by the
*worst* hue — the cyans and greens leave sRGB first — which holds it near 0.10 at any usable
lightness. At 0.10 the palette is brick, olive and slate: twelve technically distinct colours that
read as one dusty family. Chroma now runs to **90% of each hue's own sRGB ceiling**, and lightness
was swept for maximum pairwise separation rather than picked (0.63 light, 0.71 dark). Minimum
pairwise ΔE00 went from 10.23 to **13.37**, and the palette is now
`#e62c35 #bc6721 … #4576f3 #c52bd0 #dc2a87`.

**The sample was 10 of 18 edges biological.** Colour keyed to relation kind renders a mostly
biological family as one hue with a handful of oddities — correct and invisible at the same time.
The sample now spreads the kinds so every colour is on screen. A real tree will look calmer than
this, which is right; a fixture exists to exercise the rendering.

The cost is stated rather than buried: varying chroma per hue drops the closest *simulated*
dichromatic pair from ΔE00 ≈ 1.8 to ≈ **0.19**. Twelve colours at one lightness were never
dichromacy-safe at any chroma — the count is the binding constraint — so hue was never what carried
the meaning. Stroke width and dash pattern are, and the legend shows both.

## What changed

### Cards
`PersonAvatar` shows a photograph when there is one and initials when there is not, which is the
normal case rather than a placeholder: `Person.photo` is a real `MediaAsset` link in the schema, but
no read path loads it and there are no files behind the sample tree. A genealogy is mostly people
nobody has a photograph of, so the card has to look finished either way. Initials are
grapheme-segmented through `Intl.Segmenter`, because `name[0]` splits a Devanagari cluster in half
and renders a broken glyph — and this app's names are not going to be ASCII.

`lib/relations/age.ts` computes the age, and its reference year is **an argument, not a clock
read**. A living person's age depends on *now*, and the server and the browser can disagree across
a year boundary: a hydration mismatch that surfaces on exactly one day a year, which is the worst
kind to debug. The route passes the request's year through as an ordinary prop. A living person
reads `36 · b. 1990`; someone who has died reads `d. 2001 · 73`, because their age is a fact about
their life rather than a running total.

### Three colour channels, each with its own shape
The relation badge was `text-primary` green for every relationship. It is now filled by **kinship
category**: `lib/relations/category.ts` classifies a route into grandparent, parent, cousin,
sibling-child and so on, so all the grandparents scan as one group and all the cousins as another.
Category is language-independent where the term is not — *Tau* and *Chacha* are two words for one
category and correctly share a colour, which is why this is a separate module from `kinship.ts`
rather than a colour keyed to the word.

The avatar **ring** carries which side of the family the person sits on, recomputed as the focus
moves, because side-of-family is a statement about a pair and not a property of a person.

Badge ink clears **4.5:1 against its own fill** — the text threshold, since the badge is 11px text
and 3:1 is only for graphics. Both lightnesses were found by search, because the obvious approach of
scaling the ink's chroma for the fill pushed several fills outside sRGB, where a browser clamps them
to something nobody chose. Light measures 4.52:1 at the worst category, dark 6.70:1.

Three colour channels on one screen only work because each has a different shape — a chip, a ring, a
stroke — and because none of them is the sole carrier of its meaning.

### Descent flow
Parentage strokes carry a travelling dash from the parent's end towards the child's. The router
always emits a path from `source` to `target`, and for parentage the source *is* the parent, so the
direction falls out for free. `pathLength={100}` is what lets one keyframe serve every edge: the
dash array is then in hundredths of the path, so a short line and a long one animate at the same
apparent speed instead of the long one crawling.

This animates `stroke-dashoffset`, which the project's motion rule does not list. The rule exists to
keep animation off layout-triggering properties; `stroke-dashoffset` is paint-only on an SVG path
and triggers neither layout nor reflow, and there is no transform that moves a dash along an
arbitrary curve. It stops entirely under `prefers-reduced-motion`, and above 60 edges it does not
run at all — every animated stroke is a repaint per frame.

### Editing
`lib/canvas/graph-edit.ts` holds every rule as a pure `(seed, change) → seed | rejection`, with 25
tests. Acyclicity is re-implemented against the in-memory relation list rather than shared with
`lib/db/mutations/guards.ts`: the shapes differ, and the client has to refuse a drag *before* it
redraws rather than after a round trip. A rejection is a value carrying a reason a person can read,
because every one of these is something a user can legitimately try — reparenting someone onto their
own grandchild is a mistake, not an exception.

Editing is a **mode**. Dragging a new relationship and dragging to pan are the same gesture, and on
a phone so are dragging and scrolling, so reading stays the default and editing is entered
deliberately. It also keeps the read view honest: a tap re-reads the tree and cannot rewrite it.

The relation kind is chosen *before* drawing, from a grouped `select` with a live stroke swatch. A
line somebody has just dragged carries no information about what it is, and the alternatives were a
dialog after every drag or silently defaulting to biological and letting wrong data in.

Undo rather than a confirmation dialog, bounded at 25 states. Removing a person takes their
relationships with them, which needs a guard, but the common case is fixing something you did a
second ago and a modal makes that cost two taps every time.

## Three bugs the browser found that reasoning did not
- **The connection nub ate every tap.** It sat at the card's centre — geometrically right, since
  that is where the router draws every edge from, and exactly where a finger lands to select
  someone. It swallowed the tap and the inspector never opened. Moved to the card's block-end edge,
  which costs nothing because React Flow's handle geometry is not what gets drawn.
- **The chrome covered the cards.** The toolbar and inspector started as a React Flow `Panel`
  floating over the graph. `elementFromPoint` over a card behind it returned the panel, so tapping a
  person there selected nothing and the whole editing flow looked broken. Chrome that covers the
  thing it operates on is not chrome: the toolbar is now a strip above the canvas and the inspector
  is a `Resizable` sibling — which is what the project's own primitives table prescribes for a
  canvas-plus-inspector surface.
- **The viewport never refit.** `fitView` as a prop runs once, at mount, against the size the canvas
  had then. Opening the inspector took a third of that away and the graph simply fell off the edge —
  at 375px one and a half cards were visible. `RefitOnResize` refits on the next frame after the
  split changes.

Also worth recording: React Flow's handles listen for **mouse** events, not pointer events.
Synthetic `PointerEvent`s did nothing at all, which made the editing flow look broken under test
when it was not.

## Action required
- **Removing an edge by clicking it does not work.** React Flow's own route is click-to-select then
  Delete, and selection never fired when driven — the edge takes focus and carries the right
  `aria-label`, but `Enter` produced no selection so `Delete` had nothing to act on. Not chased,
  because a 2px stroke is not a touch target anyway: the inspector lists a person's relationships as
  real buttons with a Remove each, which is discoverable, 44px, and keyboard-reachable by
  construction. The select-and-Delete path is still wired and is **not** verified.
- **Nothing is saved.** Every edit lives in island state. There is no `fetchNeighbourhood`, so there
  is nothing to write back to, and a write that bypassed `lib/db/mutations` — with `current_user_id`
  set, in a transaction, with the guards applied — would be the wrong thing to build. The toolbar
  says so as soon as anything is dirty.
- **Cards are unreadable at 375px.** The tree is four columns wide, so `fitView` scales it down and
  the text goes with it. Panning and zooming work. A phone needs a different strategy — likely the
  bottom sheet already named as deferred — not a smaller copy of the desktop view.
- **A self-connection and a self-reconnect are refused silently.** React Flow blocks both before
  `onConnect` / `onReconnect` fires, so `graph-edit`'s own message never reaches the screen. The rule
  is enforced and unit-tested regardless; only the wording is unreachable.
- **The dichromatic floor is now ΔE00 0.19**, asserted purely as a regression tripwire. If colour
  ever has to carry meaning on this canvas, the number of relation kinds has to come down.
- **The legend costs about 100px on a phone** now that it lists twelve kinds. Still shown, because a
  legend behind a disclosure is a legend nobody reads, but it is the next thing to compress.

## Verification
Every command below was run in this repository.

- `bun run check` — `Checked 158 files in 45ms. No fixes applied.` Exit 0.
- `bun run typecheck` — `tsc --noEmit`, no output. Exit 0.
- `bun test` — **226 pass, 0 fail**, 18,091 assertions across 14 files. New: 25 for `graph-edit`.
- No file in `src/` exceeds 300 lines. `FamilyCanvas.tsx` reached 302 and `RefitOnResize` was
  extracted; it is 280.
- Zero physical Tailwind classes in the changed files. `git diff package.json` is unchanged from the
  previous entry — **no new dependencies**.
- **Palette re-measured:** light minimum pairwise ΔE00 13.37 and contrast 3.26; dark 13.89 and 6.83.
  Every baked chroma is within 5e-4 of 90% of the sRGB ceiling, re-derived from the gamut in the test
  rather than trusted.
- **Rendered at 1400×950:** 13 nodes, 21 edges, **12 distinct stroke colours**, 7 distinct badge
  inks, 15 flow pulses, 26 avatar elements. Ages read `d. 2001 · 73` and `36 · b. 1990`. Zero
  hydration problems, zero console errors.
- **Editing driven for real**, by dispatching the `mousedown` / `mousemove` / `mouseup` sequence
  React Flow actually listens for:
  - **Connect** — dragging You's nub onto Kabir created `p:you:kabir:parentage:biological`; 21 → 22
    edges; Undo became enabled.
  - **Kind switching** — selecting `partnership:engagement` then dragging Anita → Kabir created
    `s:anita:kabir:partnership:engagement`.
  - **Reconnect** — dragging the source anchor of `p:kamla:meera` onto Shanti produced
    `p:shanti:meera:parentage:biological`, edge count unchanged.
  - **Cycle guard** — Kabir → Rekha (his grandmother) was refused with "That would make someone
    their own ancestor." and no edge was added.
  - **Duplicate guard** — repeating You → Kabir gave "That relationship is already recorded."
  - **Undo** — 22 → 21, the new edge gone, Undo disabled again.
  - **Add Person** — 13 → 14 nodes with the inspector open on the new person; renaming to "Devi" and
    setting 1948 rendered `Devi · No recorded link · 78 · b. 1948`.
  - **Remove relationship** — the Remove button on "Step parent of Rohan" dropped that edge, 21 → 20.
  - **Remove person** — removing Rohan took his three relationships with him: 13 → 12 nodes, no
    dangling edges, inspector closed.
  - **Reciprocal labels** — Meera's five relationships list as "Biological child of Kamla",
    "Biological child of Hari", "Biological parent of You", "Step parent of Rohan", "Marriage partner
    with Arun".
- **375px:** after the refit fix all 13 nodes are on screen, against 1–2 before it. No horizontal
  overflow; the inspector stacks below the canvas at 48% and scrolls.
- **Not verified:** panning by dragging from a card (unchanged from the previous entry — the
  browser tool's `drag` is HTML5 drag-and-drop and `Input.dispatchMouseEvent` is denied by its CDP
  allowlist), the production build served, a touch device, and edge select-and-Delete.
