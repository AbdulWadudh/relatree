# The tree canvas: one anchor per person, relation-typed edges, a palette the user can override

- **Date:** 2026-08-25
- **Type:** feat
- **Scope:** `src/lib/canvas/`, `src/lib/relations/`, `src/components/canvas/`, `src/islands/canvas/`, `src/routes/t/[treeId]/`, `src/routes/demo.tsx`, `package.json`

## Summary
`/t/:treeId` renders a real canvas. Every person exposes exactly **one** connection point and
every edge touching them leaves it on its own bearing; every edge carries a colour generated from
the schema's relation taxonomy rather than picked by hand, plus a dash pattern that carries the
same meaning without colour; and any of those colours can be recoloured by the user, live, with
the choice surviving a reload. The kinship engine moved to `src/lib/relations/` where
`ARCHITECTURE.md` §6.4 has always said it belongs.

## Why

**A four-handle node is a lie about the graph.** The demo node had a top handle for parents, a
bottom one for children, and two side handles for partners, which quietly asserts that a
relationship has a side. It does not: a person's mother, son and wife are all just people they
are connected to, and the moment a node has two partners or a parent placed below it the handle
arrangement is wrong. One anchor is the honest model — but it creates the problem the anchor was
avoiding, which is that every edge then starts at the same coordinate and they stack into one
indistinguishable stroke. That problem is the substance of this change.

**Colour was doing no work.** Edges were `--muted-foreground` for parentage and `--primary` for
partnership, so the seven parentage kinds and five relationship kinds in `dbschema/common.gel`
were invisible on screen. Hand-picking twelve colours would have gone wrong in the usual way:
evenly spaced HSL hues are unevenly spaced to the eye, and a hash-to-hue gives no guarantee that
two relations land anywhere near far apart.

## What changed

### The kinship engine moved to `src/lib/relations/`
`family-graph.ts` → `graph.ts`, `kinship.ts` → `kinship.ts`, `kinship-terms.ts` → `terms.ts`, with
a new `types.ts` owning `Person` / `ParentEdge` / `SpouseEdge` and an `index.ts` barrel. Moved with
`git mv`, so the history is a rename.

`kinship()` **no longer defaults its adjacency**. The default pointed at the landing page's
invented family, which would have made `lib/relations` import from `components/` — the exact
dependency the purity rule forbids — and quietly made the marketing family the thing every other
caller depends on. The binding now lives beside the data in
`components/landing/utils/demo-family.ts`, which exports `DEMO_FAMILY`, `DEMO_ADJACENCY` and a
`demoKinship(focus, target)` the marketing surface calls. Ten call sites across six files updated.

### One anchor, and the routing that makes it work
`PersonNode` now exposes a single handle at the **centre of the card**. Serving both source and
target from one element needed `ConnectionMode.Loose`, and that is a rendering requirement rather
than a connection one: reading `getEdgePosition` in the installed `@xyflow/system`, a source is
looked up in `handleBounds.source` and a target in `handleBounds.target` under `Strict` but in
`target` **concatenated with** `source` under `Loose`. Under `Strict` a node with one source handle
resolves no target and the edge does not render at all. The alternative — a source and a target
handle overlaid at one coordinate — is two elements pretending to be one anchor.

Three pure modules do the geometry, none of which import React or `@xyflow/react`:

- **`edge-geometry.ts`** — anchors, bearings, ray/box intersection, cubics, and coordinate
  rounding. Paths are rounded to two decimals *for determinism*: an unrounded float differs in its
  last digit between environments, and a path string that differs at all is a hydration mismatch.
- **`edge-fan.ts`** — assigns each edge at a node its own departure bearing. The sorted bearings
  are cut at their widest gap and unwrapped (without which a run straddling 0° reads as maximally
  far apart and never gets fanned), then a single monotone push guarantees a minimum gap.
- **`edge-routing.ts`** — joins boxes to edges and emits one path per edge. The visible stroke
  starts where the departure ray crosses the card's boundary inflated by 8px, which is how a
  radial anchor never paints over its own card.

**The fan was rewritten mid-task after the browser disagreed with the design.** The first version
grouped collided edges and spread each group about its own centre. On the real canvas that put two
strokes at Meera's anchor **17.1° apart under a 20° step** — because separating a group can push a
member towards an edge that was never in it. A monotone push has no such gap: on a monotone
sequence the minimum over all pairs *is* the minimum over consecutive pairs. Measured again
afterwards, the global minimum across all eleven multi-degree nodes is **exactly 20.00°**, with the
closest two departure points 34.2px apart.

### Generated edge colours
`lib/canvas/edge-palette.ts` is pure, deterministic and **dependency-free** — a colour is
arithmetic on a kind's index. Twelve relation kinds (`parentage:` × 7, `partnership:` × 5; the two
`unknown` members stay distinct kinds because they are different relationships that share a word),
hues at the maximum angular separation the circle allows (30°), lightness and chroma pinned per
theme so no edge is quieter than another.

The **global hue rotation of 25° is not cosmetic**. Dichromatic vision collapses the hue circle
onto roughly one axis, and where that axis falls relative to twelve fixed hues depends on the
rotation, so the rotation was found by exhaustive search over lightness, chroma and rotation
against CIEDE2000 under Machado et al. (2009) simulation, constrained to ≥ 3:1 contrast (WCAG
1.4.11, the non-text threshold that governs a stroke — not 4.5:1, which would force the palette so
dark on white that hue separation collapses).

**The honest result, which changed the design.** Twelve colours at fixed lightness and chroma
**cannot** be made mutually distinguishable under dichromacy. The measured ceiling is ΔE00 **1.76**
(light) / **1.82** (dark) between the closest simulated pair — below the ~2.3 just-noticeable
difference. The same search finds ΔE00 ≈ 5.9 at six kinds, so **the count is the binding
constraint, not the tuning**. Colour therefore cannot be the carrier of meaning here, which makes
`edgeSignature` load-bearing rather than decorative: stroke **width** names the family (2.25 vs
1.5) and a **dash pattern** names the kind within it, all twelve `(dash, width)` signatures
distinct and all dash patterns distinct within a family, so the taxonomy reads in greyscale. That
is what actually satisfies WCAG 1.4.1. `RelationshipStatus` is not given hues at all — a dissolved
union gets the genealogical double tick across its midpoint, because separated, divorced, annulled
and widowed qualify the *same* relationship rather than naming four more.

`palette-audit.ts` carries the one colour dependency and is deliberately split from the generator,
so generation stays dependency-free. It serves the test suite and the picker from one
implementation — a warning the user sees and a threshold the suite enforces must not disagree.

### User overrides
Colours reach the canvas as **CSS custom properties**, declared by the server as a generated
`<style>` (both themes, from `edge-palette.ts`, so the palette is never transcribed into
`style.css` by hand). Edge components reference `var(--edge-<kind>)` and never read a colour from
React state, so an override is one `setProperty` on the scope element — a style change, not a
re-render of any node, edge or path. Nothing reads storage during render: state starts empty,
matching the server, and the stored palette loads in an effect.

`palette-storage.ts` validates with `zod` against one versioned key (`RELATREE_PALETTE_V1`).
Corrupt data loses silently, because a palette is a preference and throwing would take the canvas
down over a colour. `PaletteEditor` warns and never vetoes: it names the relation a colour clashes
with and the vision model it clashes under, and applies the colour anyway.

The palette scope is deliberately **not** the element carrying `data-canvas-surface` — that one is
`touch-action: none` for the React Flow viewport, and nesting the picker inside it would stop the
panel scrolling on a phone.

### Three bugs the browser found that reasoning did not
- **A real hydration mismatch.** Base UI's `ScrollArea` calls `useBaseUiId()` **with no argument**,
  so it never forwards a caller's `id` — the escape hatch `CLAUDE.md` prescribes for registry
  components that generate ids does not exist for this one. Server-rendering it inside an island
  produced `base-ui-_R_2_-viewport` against `base-ui-_R_2d9a_-viewport`. The editor is now
  mount-gated, which costs nothing: a colour picker needs the pointer, and the no-JavaScript reader
  is served by the legend, which is SSR.
- **Re-reading the tree was pointer-only.** `onNodeClick` fires for the pointer alone. Driving it
  from React Flow's selection instead does not work here — changing the focal person rebuilds every
  node object, wiping the selection that caused the change. The card now carries a real `<button>`,
  so a tap, Enter and Space are one event with the platform's own focus ring.
- **That button then did nothing to a tap.** React Flow computes
  `hasPointerEvents = isSelectable || isDraggable || onClick || onMouse*` and writes
  `pointer-events: none` onto the wrapper when all are false — which this canvas makes true.
  `elementFromPoint` over a card returned `.react-flow__pane`. Fixed with `pointer-events-auto` on
  the button. It carries `nodrag` but deliberately **not** `nopan`: on a phone most of the canvas
  *is* cards, so a card that swallowed the pan gesture would leave nowhere to drag from.

### Reference material
Both pages in the brief were read. **`reactflow.dev/examples/edges/edge-routing` is a Pro example
and its source is paywalled** — only the prose is public, which says it delegates to `libavoid`;
nothing was taken from it beyond confirming that routing belongs outside the component that draws
it. From `react-flow-smart-edge`'s docs, three ideas transferred and none of the machinery did:
*floating* endpoints derived from node geometry (the single-anchor primitive), `nodePadding`
inflating a box before intersection, and `routeOnlyWhenBlocked`'s observation that most edges need
no search. Its A* grid, Web Worker and LRU cache would be cost without benefit over ranked
generational rows. **It is not installed.**

### Required skills
`ui-styling` and `ui-ux-pro-max` were invoked before any component code; `web-design-guidelines`
ran afterwards as the review gate and produced the keyboard-access fix above plus: a focus
indicator (base.css styles `:focus-visible` only for built-in node types, so a custom type had
none), `edgesFocusable={false}` (an edge was a tab stop with no visible indicator and no action),
`?focus=` in the URL per `ARCHITECTURE.md` §5.1, legend labels held at 12px, `name` on the hex
input, and Title Case on controls to match the buttons already in the codebase.

## Action required
- **The tree is sample data.** `fetchNeighbourhood` is out of scope for this slice, so there is no
  query returning parentage rows with their link property or `Relationship` rows with their kind and
  status. `/t/:treeId` seeds from the landing page's family and says so on screen via `isSample`.
  `components/canvas/sample-neighbourhood.ts` is deleted when the real query lands; nothing else
  imports it.
- **Two new dependencies, both colour-domain, justified under CLAUDE.md rule 4.** `culori@4.0.2`
  (MIT, 0 deps, ESM, `culori/fn` for tree-shaking, `sideEffects` declared) for CIEDE2000, the
  Machado deficiency matrices and WCAG contrast — published colour science that should not be
  transcribed by hand. `react-colorful@5.8.0` (MIT, 0 deps, 3.1KB, updated last month) for the
  picker; **checked for `useId` before adoption** and it has none, and its surfaces are
  `role="slider"` with `aria-valuenow` so they are keyboard-operable as shipped. Rejected:
  `colorjs.io` (15.8MB unpacked, pre-1.0) and `@uiw/react-color` (20 transitive deps).
- **Edges still cross *intervening* cards.** A grandparent linked straight to a grandchild passes
  over the parent between them. That is the layout, not the router: `generational.ts` orders ranks
  by birth year and does not minimise crossings, and clearing an obstacle needs the pathfinding
  this router deliberately does not have. Asserted as a known limit in
  `tests/lib/canvas/edge-routing.test.ts` so it cannot change meaning silently.
- **An override is one colour, applied in both themes.** The generated defaults switch per theme;
  a user's choice does not. The contrast warning is measured against the theme in use.
- **The picker island costs 35.9 kB gzipped**, most of it culori's eight registered colour spaces
  plus the CIEDE2000 and deficiency matrices, and it loads whenever the canvas page hydrates rather
  than when someone opens the disclosure. The audit only runs once a colour is actually chosen, so a
  dynamic `import()` of `palette-audit` would take culori off the canvas page's initial payload
  entirely. Measured and left alone deliberately: it is a change with no test coverage behind it and
  bundle budgets were not part of this slice.
- **Cards are small at 375px.** The tree is wider than the viewport, so `fitView` scales it down and
  the card text is hard to read. Panning and zooming work; legibility at phone width is a separate
  pass.
- **No theme toggle exists**, so `.dark` is never applied in production. Dark mode was verified by
  adding the class by hand. Related and *not* fixed here, because it is a shared-stylesheet change
  outside this slice: `.dark` should also set `color-scheme: dark` so native controls and
  scrollbars follow.
- **Deferred, all named in the brief as out of scope:** `focus-bus`, the inspector bottom sheet,
  the relation-path popover, `fetchNeighbourhood` EdgeQL, the expand-all safeguard,
  `lib/relations/age.ts`, the `/trees` route, and **server-side palette persistence** (per user or
  per tree in Gel — needs a schema change).

## Verification
Every command below was run in this repository.

- `bun run check` — `Checked 147 files in 45ms. No fixes applied.` Exit 0.
- `bun run typecheck` — `tsc --noEmit`, no output. Exit 0.
- `bun test` — **199 pass, 0 fail**, 17,995 assertions across 13 files. The 16 `ECONNREFUSED`
  failures noted in the brief did not occur: the Gel instance was up, so the DB-backed suites ran
  and passed. New: 73 across `tests/lib/canvas/` (palette 22, routing 24, storage 27); the
  relocated kinship suite passes 15/15 at `tests/lib/relations/`.
- `git diff package.json` — only `culori`, `react-colorful`, `@types/culori`. No
  `react-flow-smart-edge`; `node_modules/@tisoap` does not exist.
- **No file in `src/` exceeds 300 lines.** Largest touched: `PaletteEditor.tsx` 220,
  `palette-audit.ts` 210. `edge-routing.ts` hit 304 during authoring and was split — the fan moved
  to `edge-fan.ts`.
- **Zero physical Tailwind classes** in the new and touched files (`ml-*`, `mr-*`, `pl-*`, `pr-*`,
  `left-*`, `right-*`, `border-l/r-*`, `text-left/right`). Where React Flow forces a physical axis
  it is commented: `Position.Top` in `PersonNode`, used only to choose which edge of the handle box
  is reported, never which side a relationship leaves from.
- **Anchor geometry, measured in the browser:** one handle per node across all 13 nodes, and the
  handle centre is **0.00px** from the card centre in both axes — React Flow's model of the
  connection point and the router's agree exactly.
- **Fan separation, measured from the rendered paths' control points:** global minimum departure
  angle **20.00°** across all 11 multi-degree nodes, closest departure points **34.2px** apart.
  Meera's anchor carries **5 edges**, all individually traceable. An earlier 18.1° reading was a
  measurement artefact — a chord sampled 14px along a curve, not the tangent.
- **Live recolour, persistence, reset:** setting `parentage:biological` to `#0a5cff` moved the
  rendered stroke from `oklch(0.63 0.105 25)` to `rgb(10, 92, 255)` immediately; it survived a
  reload; per-relation reset restored `oklch(0.63 0.105 25)` while leaving a second override
  intact; `Reset All` restored every default, removed the storage key, and left no inline style.
- **Both warning branches fired.** `#fbfbfb` → "Contrast against the canvas is 1.0:1, below the 3:1
  needed to stay visible." Setting biological to adoptive's own colour → "Too close to Adoptive
  parent to tell apart." **and** "Indistinguishable from Foster parent for readers with
  deuteranopia" — a collision normal vision does not show. The colour applied regardless.
- **Corrupted storage, four values** (`not json at all {{{`, wrong version, a JSON array, an
  unknown relation kind plus a numeric colour): every one fell back to the generated defaults, 13
  nodes and 18 paths still rendered, zero uncaught errors.
- **Hydration: 0 problems** on every load after the `ScrollArea` fix, checked repeatedly.
- **375px, light and dark:** no horizontal overflow, the root does not scroll, legend visible, tap
  → `?focus=rekha`, colour change live and persisted. Dark switched the generated palette to
  `oklch(0.75 0.125 25)` while the override held.
- **Keyboard:** exactly one tab stop per node (13 buttons, 0 focusable wrappers); Enter **and**
  Space both re-read the tree and update the URL; accessible names read "Read the tree from Kabir,
  Bhanja".
- **`?focus=meera` honoured by the server** — Meera renders as the focal card and "You" is
  relabelled `Santaan`.
- **`/demo` still works** after taking the shared node and edge components: 13 nodes, 18 paths, one
  handle each, colours resolving, no console problems, re-reading from Kabir relabels "You".
- **Not verified: panning by dragging from a card.** The pan filter in the installed
  `@xyflow/system` rejects only `nopan` / `nowheel` targets, the button is not inside a `.nopan`
  subtree, and a `mousedown` on it was confirmed to reach `.react-flow__pane` where d3-zoom
  listens — so it should pan. A real drag gesture could not be driven: the browser tool's `drag` is
  HTML5 drag-and-drop, and `Input.dispatchMouseEvent` is denied by its CDP allowlist.
- `bun run build` — client and SSR environments both built (`✓ built in 663ms` / `✓ built in
  720ms`), so culori's raw-ESM `culori/fn` entry and react-colorful both bundle. Largest new
  client chunks: `PaletteEditor` 112.89 kB (gzip 35.91 kB), `edges` 178.42 kB (gzip 57.88 kB, this
  is where `@xyflow/react` lands).
- **Not verified: the production build served.** `bun run start` was not exercised; verification was
  against the dev server.
- **Not verified: a touch device**, and the canvas under `prefers-reduced-motion` (nothing in this
  slice animates, so there should be nothing to reduce).
