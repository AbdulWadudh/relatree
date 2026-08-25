# A canvas that reads as a family tree: junction routing, couples together, one line per couple

- **Date:** 2026-08-26
- **Type:** fix
- **Scope:** `src/lib/canvas/`, `src/lib/layout/`, `src/components/canvas/`, `src/islands/canvas/`, `components.json`, `CLAUDE.md`

## Summary

The previous canvas was reviewed on screen and rejected on four counts, all of them fair: dragging a
card showed one path and left a different one behind, lines crossed over cards, couples sat hundreds
of pixels apart so their children's lines spanned the canvas, and a couple's two parentage links drew
as two separate lines where a family chart draws one. All four are fixed. Grid pathfinding is gone,
replaced by deterministic junction routing; the layout now seats couples adjacent and puts children
under their own parents; and the icon library is standardised on Hugeicons with `@phosphor-icons/react`
removed.

## Why the path changed when you let go

The router was `@tisoap/react-flow-smart-edge`, which A\*-searches a rasterised grid for a route
around every card. Searching that grid for twenty-one edges on every pointer-move is far too much
work for a frame, so routing was skipped during a drag and a cheap stepped line stood in — the line
under the pointer was never the line you got. That was a deliberate trade, and it was the wrong one:
the mismatch made the canvas feel like it was doing something other than what it showed.

It was also structurally incapable of drawing a family tree. A\* optimises each edge in isolation, so
two children of one couple got two unrelated wandering routes. A real chart draws them as one figure:
a drop from the parents, a horizontal bar, a short stub down to each child. That is a *constraint
between* edges, not an optimisation of independent ones.

`src/lib/canvas/junction-path.ts` replaces it. Every path is four points of arithmetic:

- the bus is keyed to the **child**, so every line into one child shares a Y and two children in the
  same row share one bar — the T falls out rather than being drawn;
- a couple starts its descent from **between the two cards**, so one family drops once;
- verticals only ever run between a card's own edge and the gutter band above the row, so a path
  cannot cross a card the layout placed — no obstacle list needed;
- there is nothing expensive enough to skip during a drag, so the path under the pointer *is* the
  path on release.

`@tisoap/react-flow-smart-edge` is now unused. It is left in `package.json` pending a decision to
remove it, since removing a dependency is outside what was asked for here.

## Why couples were 808px apart

The grouping rule had two requirements in the wrong order. It kept anyone with recorded parents in
their own sibling run, so when *both* spouses had parents on the chart each stayed beside their own
siblings — Meera next to Rekha, Arun next to Vikram, the two of them 808px apart, their shared
children reaching across the whole canvas to find both parents. That is what made a child look wired
straight to a grandparent.

Fixing it naively broke the opposite requirement: letting the earlier-born spouse claim the other
split Rohan and You, who are brothers, into two different groups. The rule that satisfies both is a
priority order, now in `family-groups.ts`:

1. a married-in spouse always attaches to the anchored one, so the run stays keyed to a real parent
   set and the sibling sweep can still find the rest of the family;
2. when both are anchored, the **larger sibling group** keeps its run — tearing somebody out of a
   group of one costs nothing;
3. the first sibling's partner sits on their outward side, which is what makes the common two-child
   family read as `[anita, rohan, you, priya]`: both couples adjacent *and* the brothers together.

All six couples in the sample are now exactly one card-and-gap apart, and Rohan and You are adjacent.

## Why children were not under their parents

The placement pass could only push a row **right**. If the initial birth-order arrangement was wrong,
centring could not fix it — Vikram's parents ended up at the far right of the canvas while Vikram sat
at the far left. `row-placement.ts` now sorts each row by its target before spacing it, so a whole
family can swap sides, and it pulls the row back by the average overshoot afterwards. Without that
pull-back, repeated sweeps ratcheted the tree into a staircase drifting off-canvas.

Measured on the sample, over the previous arrangement:

| | before | after |
| --- | --- | --- |
| canvas width | 1448 | **984** |
| longest parent→child horizontal run | 1055 | **752** |
| couples not adjacent | 3 of 6 | **0 of 6** |

## Why two lines became one

Both parents drew their own descent, so a family of two parents and two children drew four drops.
Two edges now resolve to the same bus when their **kinds match**, land on the same path, and read as
the single line a family chart draws. Kinds that differ still separate by a few pixels, because a
child adopted by one parent and biological to the other is genuinely two facts and collapsing them
would hide one.

The sample data was also toned down. Eight of eighteen parentage edges used to carry a different kind
so that every palette colour was on screen at once; defensible as a fixture, indefensible as a chart.
It is now overwhelmingly biological with three exceptions. The palette's full coverage is proven by
`tests/lib/canvas/edge-palette.test.ts`, which is the right place for it.

## Dropping a line on empty space

Previously a no-op, which wasted the most direct gesture on the canvas. It now opens a menu offering
a new person at the drop point or an existing one, with **who they are** — parent, child, sibling,
partner — and the relation kind.

A sibling is worth calling out: the schema stores parentage and partnership, so a sibling is not a
row. It is one parentage row per parent the dragged-from person already has, which means it can fail,
and somebody with no recorded parents is told so rather than having a parent invented to hang the
sibling off. The rule is in `src/lib/canvas/link-roles.ts` and every row it produces still goes
through the guards in `graph-edit.ts`.

**Four connectors per card were built and then removed.** The intent was for the gesture to carry the
role — up for a parent, down for a child, a flank each for the same generation. On screen it was
worse than the idea: twelve nubs across a thirteen-person tree, crowding the cards they annotated, and
the connector a line *left* by had nothing to do with where the line was *drawn*, since a couple's
descent leaves from between two cards. One connector, role chosen in the menu.

## Icons

`@phosphor-icons/react` is removed and all five files that used it now use `@hugeicons/react` with
`@hugeicons/core-free-icons`. Two icon families in one interface is visible — stroke weight, corner
radius and optical size differ between sets. `components.json` is set to `"iconLibrary": "hugeicons"`,
and CLAUDE.md gains the rule plus the caveat that the registry does not reliably honour it, so a new
`shadcn add` needs its imports checked.

## On the styling that "breaks every time"

Investigated and not a code defect. A clean `bun run build` generates every class involved
(`.text-\[10px\]{font-size:10px}`, `.mt-0\.5`, `.grid-cols-2`, `.col-span-2` all present in
`dist/static/style.css`), and a fresh dev server renders the popover correctly. What was being seen is
a running dev server whose Tailwind scan predates files created after it started — the same staleness
that produced the phantom `Cannot find module '.../routing-context'` and `Outdated Optimize Dep`
errors during this session. A restart clears it.

## What changed

- **Added** `src/lib/canvas/junction-path.ts` — pure orthogonal routing: shared bus per child, one
  drop per couple, rounded corners clamped per corner.
- **Added** `src/lib/canvas/link-roles.ts` — what a new line means, and the sibling expansion.
- **Added** `src/lib/layout/row-placement.ts` — row ordering, spacing and the pull-back.
- **Added** `src/components/canvas/edges/use-junction-path.ts`, `ConnectionMenu.tsx`,
  `RejectionNotice.tsx`; `src/islands/canvas/use-connection-draft.ts`, `use-node-arrangement.ts`,
  `PersonEditor.tsx`.
- **Rewrote** `family-groups.ts` grouping priority and `generational.ts` refinement sweeps.
- **Rewrote** `ParentageEdge`, `PartnershipEdge` and `PersonNode` around the new router and the single
  connector; `FamilyCanvas` no longer downgrades routing during a drag.
- **Removed** `edges/use-smart-path.ts` and `edges/routing-context.tsx` (both added earlier in this
  session, both superseded); `PERSON_ANCHOR` from `types.ts`.
- **Removed** the `@phosphor-icons/react` dependency.
- **Added** `tests/lib/canvas/junction-path.test.ts` (17 tests) and
  `tests/lib/canvas/link-roles.test.ts` (11 tests).

## Action required

None for the app. Two things are worth a decision, and neither was done here because both are outside
what was asked:

- `@tisoap/react-flow-smart-edge` is installed and now unused.
- `src/lib/canvas/edge-routing.ts`, `edge-fan.ts`, `edge-geometry.ts` and
  `tests/lib/canvas/edge-routing.test.ts` are dead. They still pass, so the suite is green either way.

## Verification

- `bun run check` — pass (170 files, no fixes applied).
- `bun run typecheck` — pass, no output.
- `bun test` — **259 pass, 0 fail**, 18,180 assertions across 16 files.
- No `src` file exceeds 300 lines (`generational.ts` 211 after the split, `FamilyCanvas.tsx` 277).
- Browser, fresh dev server, 1440×900: 13 nodes, 13 handles, 21 edge paths, **no console errors**
  other than the pre-existing OpenObserve RUM CORS failures. Checked visually — junction bars,
  couples adjacent, no line over a card.
- Drop-on-empty-space driven with synthetic mouse events: the menu opened reading
  "Adding a child of You" with the kind defaulted, and "Add a new person" was reachable.
- Layout measured directly against the sample: widths, run lengths and couple gaps in the table
  above.
