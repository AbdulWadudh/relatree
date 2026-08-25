# Rebuild the marketing surface as a scroll-driven experience, and fix island hydration

- **Date:** 2026-08-25
- **Type:** feat
- **Scope:** `src/routes/index.tsx`, `src/components/landing/*`, `src/islands/landing/*`,
  `src/components/SiteFooter.tsx`, `src/components/SiteHeader.tsx`,
  `src/islands/status/LiveStatus.tsx`, `src/client.ts`, `src/routes/_renderer.tsx`,
  `src/style.css`, `src/components/PageShell.tsx`, `tests/components/landing/*`

## Summary
The landing page is now a six-act scroll-driven page built on Motion.dev, bound to the
`<main id="main">` scroll container rather than `window`. A persistent family graph sits
behind every act, the focus walks from you to your cousin at the peak and re-reads every
kinship label on screen, and pointing at any name in the copy lights the route to that person.
The footer was rebuilt mobile-first. Icons moved from Phosphor to Hugeicons.

Along the way: **no island in this project had ever hydrated.** That is fixed.

## Why
**Island hydration was dead site-wide.** `honox/client`'s `createClient` defaults
`ISLAND_FILES` to a hardcoded `import.meta.glob('/app/islands/**/*.tsx')`. This project keeps
islands under `/src/islands`, so the glob matched nothing, no island entered the client
bundle, and `document.querySelectorAll('[data-hono-hydrated]')` returned **0** on every page.
It failed silently because an empty glob is not an error. This is the identical trap
`CLAUDE.md` already documents for `ROUTES` in `server.ts`; only the client half had been
missed. The pre-existing "Refresh" button on `/status` had therefore never worked.

**Scroll had to bind to `#main`.** `html`, `body` and the app shell are all
`overflow-hidden`, so a `window`/`document` scroll listener never fires. Motion's
`useScroll({ container })` needs a `RefObject` already populated when the hook runs, and
`#main` is an ancestor rendered by `PageShell`, outside the island's React tree. Relying on
layout-effect ordering to populate that ref is precisely the silent-failure mode worth
avoiding, so `useActProgress` owns its own passive listener and `ResizeObserver` instead.

**One island, not six.** The acts share one graph, one focus and one highlight. Six islands
would have forced cross-island communication; one island keeps all of it inside a single
React root, which is what the architecture rules ask for.

## What changed
- **`src/components/landing/kinship.ts`** — a real kinship engine: BFS for the hop chain over
  parent, child, derived-sibling and spouse edges; lowest-common-ancestor for the relationship
  name; maternal/paternal side; cousin degree and removal. It is pure and has no imports from
  `app/`, `lib/db` or React. Marked in-file as demo-only, to be deleted when `lib/relations`
  lands.
- **`family-data.ts`** — 13 invented people across four generations, with growth stages so the
  graph grows as the page is read.
- **`scroll-math.ts`** — `spanProgress`, `pinProgress`, `window01`, `staggerWindow`, `stageAt`.
  Pure, DOM-free, unit-tested.
- **`use-act-progress.ts`** — binds to `#main`, rAF-throttled, `ResizeObserver` on container and
  element, re-measures after `document.fonts.ready`. **Resting values are the finished state**
  (`span` rests at 1, `pin` at 0), so with no JavaScript and under reduced motion the page
  renders complete and no subscription is attached at all.
- **Six acts** — `ActOpen` (kinetic + pin), `ActPair` (reveal), `ActBranch` (flow + in, the
  authored silence), `ActTree` (pinned peak, 300dvh), `ActQuestion` (lateral rail),
  `ActClose` (parallax + a real input).
- **`LivingGraph`** — one fixed SVG world behind the whole page, `aria-hidden`, grows by stage,
  comes forward at the peak.
- **Signature move** — `PersonName` + `KinshipReadout`: pointing at or tabbing to any name in
  the copy lights the exact route in the graph and spells the hop chain. The relationship is
  also in the accessible name, so the fact is available without performing the interaction.
- **`SiteFooter`** — rebuilt at 375px first: brand, description, Product and Legal groups,
  44px targets, `/privacy` `/terms` `/status`. Uses the mark plus live text rather than the
  full lockup, whose darkest glyphs are deep navy and cannot be trusted on a dark ground.
- **`SiteHeader`** — carries a scroll position readout (`ScrollProgress`, `scaleX` only).
- **Icons** — Phosphor replaced by `@hugeicons/react` + `@hugeicons/core-free-icons`, both
  already dependencies. Nothing was installed. Hugeicons ships icons as data
  (`<HugeiconsIcon icon={X} />`) and has no `'use client'` directive, so it SSRs without
  Phosphor's `/dist/ssr` subpath.
- **`src/client.ts`** — added `ISLAND_FILES: import.meta.glob('/src/islands/**/*.tsx')`. One
  line. This is the hydration fix.

### Art direction, after review
The first pass shipped as a white page with grey hairlines and one entrance effect, and it was
rejected on sight. Two things were wrong and both were real defects, not taste:

- **The background graph rendered each person's name as SVG text.** At viewBox scale those
  came out around 37px on a 1440px viewport, larger than the body copy, and cut straight
  through the headline: "Nadia" inside "is not a picture.", "Otto" under the call to action.
  The graph now carries **no text at all**. It is nodes, edges and light; every fact it used
  to spell out is already written in the acts, where it can be read and announced properly.
  Growth is also expressed as brightness rather than existence, so nothing blinks out of the
  frame on the first scroll.
- **All six acts shared one entrance:** `opacity 0→1` plus `translateY 18→0`. The device table
  claimed kinetic, reveal, flow, pin, pan and parallax; the variety was in layout only. There
  are now three distinct entrance devices (`Reveal`, `SettleIn`, `MaskRise`), a differential
  per-line parallax on the hero, and a masked roll on the peak's labels.

The surface is now **dark cinematic**, scoped to `[data-surface='marketing']` in `style.css`
and hung off one attribute on `PageShell`'s `<main>`. Warm charcoal rather than neutral black,
a luminous emerald lifted well above the light theme's primary, and atmosphere (`--surface-glow`,
`--surface-vignette`) mixed from the tokens with `color-mix` so no component hardcodes a colour.
`/t/demo` and everything under `src/routes/t/` keep the light theme untouched, verified by the
attribute being absent from that page's HTML.

### Bugs found only by running it
- **Hydration never ran** (above). Found by clicking a button in a real browser.
- **Scroll lurched ~421px at the peak.** `AnimatePresence mode="wait"` empties all 13 `<dd>`
  cells during the swap; Chrome's scroll anchoring read the collapse as content resizing and
  compensated by moving the scroll position — at the exact moment the peak lands. Fixed with
  `min-h-5` on the cell and `[overflow-anchor:none]` on the act. Measured drift is now **0**.
- **Three rows of the peak were unreachable at 375px.** The pinned card was 902px inside an
  812px viewport, and pinned content cannot be scrolled to. Tightened to 762px.
- **The pinned card slid under the sticky header.** Added top clearance.
- **The dev server hydrated nothing, even after the `client.ts` fix.** Every island module
  threw `@vitejs/plugin-react can't detect preamble` on import. The plugin injects its Fast
  Refresh preamble via Vite's `transformIndexHtml`, and HonoX renders the document through the
  React SSR renderer, so there is no `index.html` for that hook to touch. Latent until islands
  actually loaded client-side. Fixed with a dev-only preamble `<script>` in `_renderer.tsx`,
  placed before the client entry and stripped from production (`0` occurrences in built HTML).
- **The peak's rolling labels stuck at `translateY(21px)`.** Percentage-based `y` inside
  `AnimatePresence mode="wait"` never resolved, so twelve of the thirteen labels sat pushed
  outside their own `overflow-hidden` mask and read as blank. Pixel offsets fixed it.
- **Parallax has no safe resting value.** An act's span rests at 1, the far end of the travel,
  so the hero's per-line parallax parked the headline about 80px out of place under reduced
  motion. Parallax styles are now attached only via `useMotionEnabled`, which is false during
  SSR and the first client render, so hydration still matches.
- **The peak stranded its own heading.** A late reveal window inside a 300dvh pinned act left
  the heading alone above an empty card for most of the scroll. The table is now present
  almost as soon as the act pins; the drama is the labels re-reading, not an entrance.
- **The header was never vertically centred.** `pt-[env(safe-area-inset-top)] pb-2` used the
  notch inset *instead of* top padding rather than *in addition to* it, so on any device
  without a notch the top padding resolved to `0` against `8px` at the bottom: measured 0px
  above the brand and 9px below. Now `pt-[calc(0.5rem+env(safe-area-inset-top))]`, symmetric
  at 8px on both edges and still clearing a notch. **`AppShell.tsx` carries the identical bug
  on the app chrome and was left alone as out of scope.**
- **The primary CTA painted at ~66% opacity.** Act 1 sits at span ≈ 0.385 on first paint, so
  its later-staggered items were caught mid-entrance. `Reveal` now takes a `window` prop and
  the hero uses one that has closed by then.

## Action required
- **Bump `config.app.version`.** Client assets are versioned, not content-hashed
  (`?v=${config.app.version}`), so this client change ships stale JavaScript without a bump.
  It is still `0.0.1`.
- **Act 1's headline does not animate.** See Verification. A flash-free on-load assembly needs
  a pre-paint inline script that sets the hidden state before first paint. `_renderer.tsx` is
  now touched by this change anyway, so that fix is cheaper than it was, but it was not
  requested and has not been made.
- **`src/components/landing/kinship.ts` duplicates work that belongs in `lib/relations`.**
  Delete it when the real engine exists; the tests move with it.
- **The demo family is invented data.** It is sample content for the marketing page only.

## Verification
Every command below was run in this repository.

- `bun run check` — `Checked 69 files. No fixes applied.` Exit 0.
- `bun run typecheck` — `tsc --noEmit`, no output. Exit 0.
- `bun test` — **73 pass, 0 fail**, 1185 assertions across 4 files (42 pre-existing + 31 new
  covering the kinship engine and the scroll arithmetic).
- `bun run build` — both client and SSR environments built. Islands now emit real chunks:
  `LandingExperience` 57KB, `LiveStatus` 5.3KB, `ScrollProgress` 841B. Before the `client.ts`
  fix, **none of these chunks existed**.
- **Served the production build on port 3100** (3000 was occupied by a dev server and was left
  alone; checked with `Get-NetTCPConnection`). `/`, `/privacy`, `/terms`, `/status`, `/t/demo`
  all → **200**.
- **Dev server verified too**, not just the production build: progress bar 0 → 0.387 → 0.549
  → 0.678, graph 0.14 → 0.62, nodes 13 → 6 → 13, focus You → Iris, vantage button click works,
  **zero page errors**. Production re-verified with the HTTP cache disabled.
- **Hydration** — `[data-hono-hydrated]` count is **2** (was 0). `/status` Refresh now works:
  timestamp advanced `3:18:19 AM` → `3:18:22 AM` and the transient `Refreshing…` label fired.
- **Scroll animation actually runs**, sampled in a real browser against `#main`: progress bar
  0 → 0.19 → 0.39 → 0.55 → 0.68 → 0.81; graph opacity 0.14 → 0.48 → 0.50 → 0.15; graph nodes
  1 → 6 → 13; focus flips You → Iris at the peak.
- **Stagger** measured entering act 3: `[0,0,0,0,0,0]` → `[0.94,0.85,0.59,0,0,0]` →
  `[0.99,0.99,0.99,0.96,0.90,0.75]` → `[1,1,1,1,0.99,0.99]`. Monotonic across items.
- **Signature move** verified via keyboard focus, not just hover: focusing inline "Layla" lit
  one graph edge and produced `Layla read from You: Mother`, chain `You → Mother`.
- **`prefers-reduced-motion: reduce`** emulated (`matchMedia` confirmed `true`). Across all 78
  animated elements at top, mid-scroll and bottom: **0 hidden, 0 transform-shifted**. Focus
  stays on You (no scroll subscription attached); the rail falls back to natively scrollable so
  all six cards stay reachable.
- **Screenshots read** at 375, 768 and 1440 mid-scroll. No horizontal overflow at any width
  (`scrollWidth === clientWidth`; zero elements exceeding the viewport at 375). Page length
  8.71 viewport-heights at 375, 7.49 at 768.
- **Tab order** walked 9 stops: skip link → brand → Status → Open a tree → hero CTAs → inline
  names → vantage buttons. Every stop has a visible focus ring.
- `/web-design-guidelines` re-run against every changed file. Fixed: placeholder now ends with
  an ellipsis and shows a pattern; `scroll-mt-24` on all six act headings and on inline names;
  `translate="no"` on the brand name; two em dashes removed from visible copy.
- **Not verified: a real phone.** Headless Chrome cannot reproduce iOS touch scrolling,
  Low Power Mode, or Safari's sticky/`dvh` behaviour.
- **Not verified: dark mode.** Only the light theme was exercised.
- **Not fixed: act 1's headline does not assemble.** See Action required.
