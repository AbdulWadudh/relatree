# Sign-in, a demo sandbox on React Flow, and the registry primitives behind them

- **Date:** 2026-08-25
- **Type:** feat
- **Scope:** `src/routes/`, `src/islands/`, `src/components/`, `src/lib/layout/`, `src/lib/relations/`, `package.json`, `CLAUDE.md`

## Summary
The product now has a way in and something to try. `/signin` works end to end against Gel;
`/demo` is a React Flow canvas over the landing page's family that a visitor can extend without
an account. Four registry primitives replace hand-rolled equivalents and are now a written rule.
The landing page's animated graph was removed.

## Why
Two things were missing that made the rest untestable. There was **no visible way to sign in** —
the header offered "Open a tree" to signed-out visitors, which sent them to an empty canvas with
no route back. And the only demonstration of the product was a marketing animation; nothing
showed what the app actually is.

## What changed

### Sign-in
`/signin` on the marketing surface: Google first, then email and password. A plain `<form>` that
posts and redirects — the only JavaScript is the password visibility toggle, and the form works
without it. `autocomplete` on both fields, `spellcheck` off, 44px targets, and **paste is never
intercepted**: blocking it defeats password managers and turns sign-in into a memory test under
WCAG 2.2. Google sign-in doubles as that criterion's non-cognitive path and only renders when
credentials are configured.

A rejected attempt returns as a fresh page load carrying `?error=<kind>`, so the error summary is
an island purely to move focus to itself — the documented WCAG 2.2 pattern, and `autoFocus` is
correctly a lint error everywhere else. It costs nothing on the happy path: with no error there
is no element, so nothing hydrates.

Both primary CTAs now swap on session state, decided on the server: `Sign In` → `/signin` when
signed out, `Open a tree` → `/trees` when signed in. Threaded as `signedIn` through `PageShell`.

### The demo sandbox
`/demo` renders the invented family as a **React Flow canvas** — the first use of `@xyflow/react`,
which had been installed and imported by nothing since Phase 1. Click a person to re-read the
whole tree from them; add someone with a single edge and every label recomputes.

**Nothing is saved.** No session, no database write: the graph lives in island state and is gone
on reload. Every write in this product goes through `lib/db/mutations` with `current_user_id` set
and the guards applied, and a sandbox that quietly bypassed that would be the wrong thing to
build. The page says so above the fold.

Two pieces of Phase 2 fell out of this and were written properly rather than faked:

- **`lib/layout/generational.ts`** — pure, deterministic, no layout dependency. Generation is one
  deeper than a person's *deepest* parent, so no parentage line points upward; ranks order by
  birth year with an id tiebreak so nothing reshuffles between renders; spouses are pulled beside
  their partner.
- **The kinship engine is now parameterised.** It derived one fixed adjacency from the demo family
  at module load, which is useless the moment somebody can add a person. Graph and traversal moved
  to `family-graph.ts`; `kinship.ts` keeps term composition and takes an `Adjacency` argument that
  defaults to the demo family, so no existing call site changed. This also brought `kinship.ts`
  from 330 lines to 234, clearing a standing Definition-of-Done violation.

### Registry primitives, and a rule
`HoverCard`, `ScrollArea`, `Resizable`, `Select`, `Combobox`, `Toaster` added via the CLI, and a
**"Component primitives"** section in `CLAUDE.md` makes the mapping binding.

`PersonName`'s viewport-pinned kinship panel is deleted; the answer is now a `HoverCard` anchored
under the name, showing the route with each hop's person in brackets — `Maa (Meera)`. The relation
leads and the name follows, because the route is the argument and the name only answers *which*.

Three registry outputs were corrected rather than accepted: `sonner.tsx` shipped wired to
`next-themes` (a Next.js provider with no place here) and cast past the resulting type hole;
`scroll-area.tsx` and `combobox.tsx` shipped `"use client"`; `input-group.tsx` shipped an
`as HTMLElement` cast and two a11y errors.

### The landing graph was removed
`LivingGraph` and its highlight module are gone, along with the state that only served them:
growth stages, split detection, side alternation, cross-fade, depth drift, `useStageReport`,
`useActReport`, `onPeak`, and the `onHighlight` plumbing threaded through five acts.
`LandingExperience` went from ~200 lines of coordination to about 50.

It was removed after several attempts to keep it off the copy failed in different ways: behind
the text below the split breakpoint, and crossing the text during any transition above it. A
diagram that has to be read through paragraphs is worse than no diagram.

## Action required
- **`/trees` does not exist.** Signed-in users get a 404 from both CTAs. It is the next piece and
  is what actually satisfies Phase 1's exit criterion through a browser.
- **`/signup` does not exist** either; `/signin` links to it.
- **The canvas is a boxed region on a marketing page, not the product.** It needs to be full
  screen, edges need to distinguish maternal from paternal lines, nodes need photos and ages
  rather than birth years, and there is no view or edit affordance. Reviewed and agreed as the
  next canvas pass.
- **The kinship vocabulary has two visible holes** the canvas now makes obvious: no
  ego's-own-marriage in-laws (sasur, saas, jija, bhabhi, devar, nanad), and no great-grandparents.
  Both fall back to "Related, N steps away" rather than inventing a term, which is the right
  failure, but they are the most conspicuous gaps.
- **`react-resizable-panels` is a new dependency**, added under CLAUDE.md rule 4. Drag-to-resize
  with keyboard support and constraint solving is not something the existing stack does.
- **The portal/surface problem will recur.** Every portalled popup needs `surface="marketing"`
  until `data-surface` moves up to `<body>` from the renderer.

## Verification
Every command below was run in this repository.

- `bun run check` — `Checked 125 files. No fixes applied.` Exit 0.
- `bun run typecheck` — `tsc --noEmit`, no output. Exit 0.
- `bun test` — **126 pass, 0 fail**, 1533 assertions across 10 files.
- `bun run build` — client and SSR environments both built.
- **Auth exercised end to end** against the running server, twice — once on the production build
  and once on the dev server:
  `signup 303 → /trees` · `wrong password 303 → /signin?error=invalid_credentials` ·
  `correct password 303 → /trees` · `signed-in /signin 303 → /trees` · `sign out 303 → /`.
  Test accounts removed afterwards; the instance reports 0 users.
- **CTA state proven both ways**: signed out renders 2 × `href="/signin"`; signed in renders
  2 × `href="/trees"`.
- **Canvas driven in a real browser at 1200×900**: 13 nodes, 18 edges, controls present, combobox
  present, **0 console problems**. Adding a person and re-reading from them was performed and
  verified: `Anjali` added as child-of *you* labelled **Beti**, and refocusing on her turned Meera
  into **Nani** and Arun into **Nana**.
- **Three hydration mismatches found and fixed**, each verified back to `hydration errors: 0`:
  Base UI's auto-generated ids on the hover-card trigger and the demo form (HonoX hydrates each
  island as its own React root, so `useId` counters disagree), and `<honox-island>` defaulting to
  `display: inline`, which silently dropped every vertical margin around an island.
- **Not verified:** the Google flow against Google's own servers. The code exchange and userinfo
  call have never run against the live provider; `resolveProviderIdentity` is tested with
  synthesised profiles. Needs a browser pass with real credentials.
- **Not verified:** the demo canvas on a touch device, and at viewports below 900px.
